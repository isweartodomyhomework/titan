// Player jobs (paid player contracts, services/player-contracts, "workshop
// contracts" to players) in the contract handlers of ./contracts.ts. The
// fail-closed PLAYER_JOBS_COMMUNITY_ENABLED flag holds them off on community
// servers (money.md 2: a community server could produce paid completions):
// while it is not exactly true, a community or dev server neither offers,
// accepts, counts nor pays a player job. Official servers and the website
// always do; the flag used to hold them off there too, so every workshop
// contract listed in the ConTracker answered "Failed to fetch" (#1174).
// A workshop contract task can be limited to some servers (#1003): any other
// server gets a filter that never matches and its counters are ignored.
import type { mongoose } from "@hype/db";
import type { LawFilter, RewardView } from "@hype/game-contract";

import { featureOn } from "../../../lib/feature-gate";
import {
	acceptPlayerContract,
	payPlayerTurnIn,
} from "../../player-contracts/game";
import { taskCountsOn } from "../../player-contracts/targets";
import type { EventCtx } from "../core/registry";
import type { GameServerCtx } from "../core/types";
import type { ContractInfo } from "./contract-info";
import { filterOf } from "./law";

type Id = mongoose.Types.ObjectId;

/** Whether this server (or the website, `official`) may offer, count and pay player jobs. */
export const playerJobsAllowed = (server: Pick<GameServerCtx, "trust">) =>
	server.trust === "official" || featureOn("PLAYER_JOBS_COMMUNITY_ENABLED");

/** Never matches: a task limited to other servers counts nothing here. */
const OTHER_SERVER: LawFilter = { gamemodes: { any: ["!other-server"] }, v: 1 };

/**
 * The filter a server gets for a run task: its stored law, or one that never
 * matches when the task names servers and this server is not one of them.
 */
export function taskFilterOn(
	t: { data?: unknown; filter?: unknown },
	server: Pick<GameServerCtx, "_id">
): LawFilter {
	if (!taskCountsOn(t.data, server._id)) {
		return OTHER_SERVER;
	}
	const data = (t.data ?? {}) as {
		gamemode?: string;
		map?: string;
		parameters?: string;
	};
	return filterOf({ filter: t.filter, ...data });
}

function rejectWhenOff(ctx: EventCtx): void {
	if (!playerJobsAllowed(ctx.server)) {
		ctx.reject(
			"CONTRACT_DISABLED",
			"This contract is not available right now."
		);
	}
}

/** `contracts.accept` of a player job: the flag, then its gates and hold. */
export async function acceptPlayerJob(
	ctx: EventCtx,
	info: Pick<ContractInfo, "id">
): Promise<void> {
	rejectWhenOff(ctx);
	await acceptPlayerContract(ctx, info.id);
}

/**
 * `contracts.turnIn` of a player job (the run is already flipped to
 * rewarded; a reject rolls that back): paid from the author's escrow, never
 * through the reward kernel (it mints).
 */
export async function turnInPlayerJob(
	ctx: EventCtx,
	run: {
		_id: Id;
		acceptedAt?: Date | null;
		completedAt?: Date | null;
		contractId: Id;
		userId: Id;
	},
	info: Pick<ContractInfo, "id" | "name">
): Promise<{ name: string; rewards: RewardView[]; skipped: string[] }> {
	rejectWhenOff(ctx);
	const paid = await payPlayerTurnIn(ctx, run, info);
	return { name: info.name, ...paid };
}
