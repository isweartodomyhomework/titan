// What the hub works out from the data. The state of a card, its clock and
// the board order are shared with the API (`@hype/contracts/contracts-hub-state`);
// the filters and sorts too (`@hype/contracts/contracts-hub-filter`).
import { displayState, endsAtMs } from "@hype/contracts/contracts-hub-state";

import type { ContractKind, HubContract } from "./types";

/** Share done, 0 to 1 (every task weighs the same): the shared helper. */
export { fractionDone } from "@hype/contracts/contract-time";
export {
	boardOrder as sortContracts,
	type DisplayState,
	displayState,
	endsAtMs,
	isOpen,
	msOf as ms,
} from "@hype/contracts/contracts-hub-state";

export const readyIds = (
	list: readonly HubContract[],
	nowMs: number
): string[] =>
	list.filter((c) => displayState(c, nowMs) === "ready").map((c) => c.id);

/** The running or late contract whose clock ends first, if any has a clock. */
export function endingSoonest(
	list: readonly HubContract[],
	nowMs: number
): { contract: HubContract; endsAt: number } | null {
	let best: { contract: HubContract; endsAt: number } | null = null;
	for (const contract of list) {
		const state = displayState(contract, nowMs);
		const endsAt =
			state === "active" || state === "late" ? endsAtMs(contract, state) : null;
		if (endsAt !== null && (best === null || endsAt < best.endsAt)) {
			best = { contract, endsAt };
		}
	}
	return best;
}

/** Quests the player holds now, for the "4 of 5" line. */
export const openCount = (
	list: readonly HubContract[],
	kind: ContractKind,
	nowMs: number
): number =>
	list.filter(
		(c) =>
			c.kind === kind &&
			["active", "late", "ready"].includes(displayState(c, nowMs))
	).length;
