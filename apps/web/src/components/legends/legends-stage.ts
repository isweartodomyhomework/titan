// Which legend the boss page, the home boss card and the contracts card put
// on the stage (#871). The community fight aims at the target of the
// rotation's turn (@hype/contracts/legends-rotation): every legend gets a
// turn of 24/7 hours a day, I to VII on even UTC days and VII to I on odd
// ones. A defeated target keeps its turn with a "Defeated" mark while the
// rest fight on; before the rotation, the awake legend with the lowest slot,
// then the next to wake.
import {
	frontLegend,
	legendOfSlot,
	nextLegend,
	rotationTurnAt,
} from "@hype/contracts/legends-hunt";

/** The two fields the pick reads. */
interface StageCandidate {
	slot: number;
	status: "asleep" | "awake" | "beaten" | "escaped";
}

/**
 * - `target`: awake and the one every hit goes to;
 * - `defeated`: the turn's legend, beaten (no hits land until the next turn);
 * - `next`: none is awake yet, this one wakes first.
 */
export type StageState = "defeated" | "next" | "target";

export interface StagePick<T> {
	legend: T;
	state: StageState;
}

/** The legend on the stage at `now`, or null once none is left to fight. */
export function stageLegend<T extends StageCandidate>(
	legends: readonly T[],
	now: Date
): StagePick<T> | null {
	const front = frontLegend(legends);
	const turn = legendOfSlot(legends, rotationTurnAt(now).slot);
	if (turn?.status === "awake") {
		return { legend: turn, state: "target" };
	}
	if (front) {
		return turn?.status === "beaten"
			? { legend: turn, state: "defeated" }
			: { legend: front, state: "target" };
	}
	const next = nextLegend(legends);
	return next ? { legend: next, state: "next" } : null;
}
