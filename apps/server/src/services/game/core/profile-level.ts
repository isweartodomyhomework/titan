// The level values of the `profile` section (#675). The join snapshot and the
// push of a rebirth both come from here, so the game always reads `level` as
// the level since the last rebirth, with the lifetime level next to it.
// `chestLuckPct` and `creditPct` are the rebirth perks (#756) the !rebirth
// panel shows.
import { rebirthBoost, rebirthRule } from "@hype/contracts/rebirth";
import { rebirthPerks } from "@hype/contracts/rebirth-perks";

import { calculateLevel } from "../../core/level";
import { type ShownLevelSource, shownLevel } from "../../core/shown-level";

/** Career XP multiplier in percent: 150 for 1.5x, 100 without a rebirth. */
export const rebirthBoostPct = (count: number): number =>
	Math.round(rebirthBoost(count) * 100);

/** `level`, `levelProgress`, `rebirth` and `score` of the `profile` section. */
export function profileLevelBody(p: ShownLevelSource | null | undefined) {
	const { level, progress } = shownLevel(p);
	const count = p?.rebirth?.count ?? 0;
	const perks = rebirthPerks(count);
	return {
		level,
		levelProgress: progress,
		rebirth: {
			boost: rebirthBoost(count),
			boostPct: rebirthBoostPct(count),
			chestLuckPct: perks.chestLuckPct,
			count,
			creditPct: perks.creditPct,
			lifetimeLevel: calculateLevel(p?.score ?? 0),
			nextLevel: rebirthRule(count + 1).level,
			spentXp: p?.rebirth?.spentXp ?? 0,
		},
		score: p?.score ?? 0,
	};
}

/** The same values as `profile.*` hot paths (`profile.rebirth.count` → 2). */
export function profileLevelHot(
	p: ShownLevelSource | null | undefined
): [string, number][] {
	const { rebirth, ...top } = profileLevelBody(p);
	return [
		...Object.entries(top).map(([key, value]): [string, number] => [
			`profile.${key}`,
			value,
		]),
		...Object.entries(rebirth).map(([key, value]): [string, number] => [
			`profile.rebirth.${key}`,
			value,
		]),
	];
}
