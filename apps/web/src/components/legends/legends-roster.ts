// The seven legends as one list for the update page's roster
// (legends-seven.tsx): the live hunt's legends while Defeat the 7 Legends is
// open, each matched to its poster and loadout (legends-seven-data.ts) by
// name, or the seven posters alone while it is not.
import {
	LEGEND_CLASS_LABEL,
	type Legend,
	type LegendsHunt,
} from "@hype/contracts/legends-hunt";

import { SEVEN, type SevenLegend } from "./legends-seven-data";
import { stageLegend } from "./legends-stage";

export interface RosterEntry {
	/** "Medic", or null while the hunt does not know the class yet. */
	classLabel: string | null;
	/** The target of the fight's rotation now (#871, legends-stage.ts). */
	front: boolean;
	key: string;
	/** The hunt's own data while it is open, else null. */
	live: Legend | null;
	name: string;
	numeral: string;
	/** A cut-out (or the hunt's own art) for the roster, or null for none. */
	poster: string | null;
	/** Their poster, power and loadout on the 3D stage, when known. */
	seven: SevenLegend | null;
	team: "red" | "blu";
}

const sameName = (a: string, b: string) =>
	a.trim().toLowerCase() === b.trim().toLowerCase();

/** The seven, in slot order, from the hunt when it is open. */
export function rosterEntries(
	hunt: LegendsHunt | null,
	now: Date = new Date()
): RosterEntry[] {
	if (!hunt) {
		return SEVEN.map((seven) => ({
			classLabel: LEGEND_CLASS_LABEL[seven.cls],
			front: false,
			key: seven.id,
			live: null,
			name: seven.name,
			numeral: seven.numeral,
			poster: seven.poster,
			seven,
			team: seven.team,
		}));
	}
	const pick = stageLegend(hunt.legends, now);
	const front = pick?.state === "target" ? pick.legend : null;
	return [...hunt.legends]
		.sort((a, b) => a.slot - b.slot)
		.map((live) => {
			const seven = SEVEN.find((s) => sameName(s.name, live.name)) ?? null;
			const art = live.art?.startsWith("https://") ? live.art : null;
			const cls = live.className ?? seven?.cls ?? null;
			return {
				classLabel: cls ? LEGEND_CLASS_LABEL[cls] : null,
				front: front?.slot === live.slot,
				key: `slot-${live.slot}`,
				live,
				name: live.name,
				numeral: live.numeral,
				poster: seven?.poster ?? art,
				seven,
				team: live.team,
			};
		});
}

/** The legend to show up close first: the one at the front, else the first. */
export function firstPick(entries: readonly RosterEntry[]): string | null {
	return (entries.find((e) => e.front) ?? entries[0])?.key ?? null;
}
