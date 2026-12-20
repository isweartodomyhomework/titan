"use client";

import {
	SEASON_STAT_GROUPS,
	SEASON_STATS,
	SEASON_XP_BOARD,
	SEASON_XP_LABEL,
	type SeasonBoardStat,
} from "@hype/contracts/progression-season-stats";
import {
	OptionSelect,
	type PickOptions,
} from "@hype/ui/components/option-select";

import { useQueryNav } from "@/components/progression/seasons";

/** Season XP first, then every season stat under its group (#472). */
export const SEASON_BOARD_OPTIONS: PickOptions<SeasonBoardStat> = [
	{ label: SEASON_XP_LABEL, value: SEASON_XP_BOARD },
	...SEASON_STAT_GROUPS.map((group) => ({
		label: group.label,
		options: SEASON_STATS.filter((s) => s.group === group.id).map((s) => ({
			label: s.label,
			value: s.id,
		})),
	})),
];

/**
 * What the season board ranks by: a menu on a computer, a bottom drawer on a
 * phone. Sets `?stat=` and keeps the season and the country.
 */
export function SeasonStatPicker({ value }: { value: SeasonBoardStat }) {
	const go = useQueryNav();
	return (
		<OptionSelect
			aria-label="Ranked by"
			className="w-48"
			onValueChange={(next) =>
				go({ stat: next === SEASON_XP_BOARD ? null : next })
			}
			options={SEASON_BOARD_OPTIONS}
			value={value}
		/>
	);
}
