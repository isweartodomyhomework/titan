// The answer for an event whose checks or transaction threw (ARCHITECTURE.md
// §5.2, §5.3 step 4): a concurrent duplicate, a stored terminal row
// (rejected / expired), or a retry, with budget breaches alerting (never
// suspending, #825), background value-flow breaches held for replay (#1134)
// and unexpected errors giving up after `maxAttempts`.
import type {
	EventEnvelope,
	EventResult,
	Retention,
} from "@hype/game-contract";

import type { BatchState } from "./batch-state";
import { alertBudgetExceeded } from "./budget-alerts";
import { holdEvent } from "./budget-hold";
import { BudgetExceeded, isValueFlow } from "./budgets";
import { isDuplicateKey, toOutcome } from "./errors";
import { countAttempt } from "./event-attempts";
import { Expired } from "./event-checks";
import { storeTerminal } from "./event-rows";
import { answerStored, findStoredRow } from "./stored-answers";
import type { ObjectId } from "./types";

/** E11000 on the GameEvent idempotency index (not some domain's unique index). */
const GAME_EVENT_KEY_RE = /game_events|installId/;

function retryResult(
	id: string,
	code: string,
	retryAfterMs?: number,
	message?: string
): EventResult {
	return {
		code,
		id,
		...(message ? { message } : {}),
		...(retryAfterMs === undefined ? {} : { retryAfterMs }),
		status: "retry",
	};
}

interface FailureInfo {
	cls: string;
	gapSkipped: boolean;
	hash: string;
	/** A type a player waits on (`maxLatencyMs`): never applied late. */
	immediate: boolean;
	maxAttempts: number;
	retention: Retention;
	userId: ObjectId | null;
}

export async function handleFailure(
	b: BatchState,
	env: EventEnvelope,
	error: unknown,
	info: FailureInfo
): Promise<EventResult> {
	// A concurrent request committed the same id first.
	if (
		isDuplicateKey(error) &&
		GAME_EVENT_KEY_RE.test(String((error as Error).message))
	) {
		const row = await findStoredRow(b.install.installId, env.seq);
		if (row) {
			return answerStored(b, env, row, info.hash);
		}
	}
	const terminal = (
		status: "rejected" | "expired",
		code: string,
		message?: string
	) =>
		storeTerminal(b, env, {
			class: info.cls,
			code,
			gapSkipped: info.gapSkipped,
			hash: info.hash,
			message,
			retention: info.retention,
			status,
			userId: info.userId,
		});
	if (error instanceof Expired) {
		return terminal("expired", error.code, error.message);
	}
	if (error instanceof BudgetExceeded) {
		// A background value flow over its cap is held, not lost: stored as
		// rejected `BUDGET_HELD` with the envelope, and applied by the replay
		// job once the budget has room (budget-hold.ts). An immediate event
		// (casino, store) is refused: its player is told nothing moved, so
		// applying it later would charge or pay someone told it failed.
		let fate: "held" | "refused" | "account" = "account";
		if (isValueFlow(error.field)) {
			fate = info.immediate ? "refused" : "held";
		}
		await alertBudgetExceeded(b.server, error, b.receivedAt, fate);
		if (fate === "held") {
			return holdEvent(b, env, error, info);
		}
	}
	const outcome = toOutcome(error);
	if (outcome.kind === "rejected") {
		return terminal("rejected", outcome.code, outcome.message);
	}
	if (outcome.unexpected) {
		b.log(`[game] ${env.type} ${env.id} failed unexpectedly`, error);
		const attempts = await countAttempt(b, env, outcome.message ?? "");
		if (attempts >= info.maxAttempts) {
			return terminal(
				"rejected",
				"INTERNAL",
				"Gave up after repeated internal errors"
			);
		}
		return retryResult(
			env.id,
			"INTERNAL",
			Math.min(60_000, 1000 * 2 ** attempts)
		);
	}
	return retryResult(
		env.id,
		outcome.code,
		outcome.retryAfterMs,
		outcome.message
	);
}
