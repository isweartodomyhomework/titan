// The numbers of a rebirth (#675), pure: what the XP since the last rebirth
// pays for. The rules themselves are `@hype/contracts/rebirth`.
import {
	REBIRTH_BADGES,
	type RebirthBadge,
	type RebirthPlan,
	rebirthBoost,
	rebirthRule,
} from "@hype/contracts/rebirth";

import { calculateLevel, xpForLevel } from "../core/level";

/**
 * Every rebirth `xp` pays for, one after the other: each needs its level and
 * uses the XP of that level; what is left counts for the next one. Null when
 * the level of the next rebirth is not reached.
 */
export function planRebirth(count: number, xp: number): RebirthPlan | null {
	let to = count;
	let spentXp = 0;
	let rule = rebirthRule(to + 1);
	while (calculateLevel(xp - spentXp) >= rule.level) {
		spentXp += xpForLevel(rule.level);
		to += 1;
		rule = rebirthRule(to + 1);
	}
	return to === count
		? null
		: {
				boost: rebirthBoost(to),
				chests: to - count,
				levelAfter: calculateLevel(xp - spentXp),
				spentXp,
				to,
			};
}

/** The next rebirth: its number, its level, and the XP it needs and uses. */
export function nextRebirth(count: number) {
	const { boost, level } = rebirthRule(count + 1);
	return { boost, level, number: count + 1, xp: xpForLevel(level) };
}

/** Every badge, with the time of the confirm that reached its number. */
export const rebirthBadges = (
	rows: readonly { at: Date; from: number; to: number }[]
): RebirthBadge[] =>
	REBIRTH_BADGES.map((rebirths) => ({
		earnedAt:
			rows
				.find((r) => r.from < rebirths && rebirths <= r.to)
				?.at.toISOString() ?? null,
		rebirths,
	}));
