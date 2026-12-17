/**
 * Legacy level curve (inc/functions.php `CalculateLevel`): one level per
 * 1 000 XP up to 25 000 XP (minimum level 1), then one per 20 000.
 */
export const LEVEL_CURVE = {
	linearPerLevel: 1000,
	linearUntil: 25_000,
	perLevelAfter: 20_000,
} as const;

/**
 * Legacy CalculateLevel(XP) (inc/functions.php):
 * XP ≤ 25,000 → floor(XP / 1000) (minimum 1); otherwise 25 + floor((XP − 25,000) / 20,000).
 */
export function calculateLevel(score: number): number {
	const xp = Math.max(0, Math.floor(score || 0));
	const { linearPerLevel, linearUntil, perLevelAfter } = LEVEL_CURVE;
	if (xp <= linearUntil) {
		return Math.max(1, Math.floor(xp / linearPerLevel));
	}
	return (
		linearUntil / linearPerLevel +
		Math.floor((xp - linearUntil) / perLevelAfter)
	);
}

/** XP where `level` starts: `calculateLevel(xpForLevel(n)) === n`. */
export function xpForLevel(level: number): number {
	const { linearPerLevel, linearUntil, perLevelAfter } = LEVEL_CURVE;
	const whole = Math.max(1, Math.floor(level));
	const linearLevels = linearUntil / linearPerLevel;
	if (whole <= linearLevels) {
		return whole <= 1 ? 0 : whole * linearPerLevel;
	}
	return linearUntil + (whole - linearLevels) * perLevelAfter;
}

/**
 * The level, the XP earned inside it and the XP the whole level takes. Level 1
 * spans 0–1 999 XP because the curve's minimum level is 1, and level 25 spans
 * 20 000 from exactly 25 000 XP on.
 */
export function levelXp(score: number): {
	into: number;
	level: number;
	span: number;
} {
	const xp = Math.max(0, Math.floor(score || 0));
	const level = calculateLevel(xp);
	const { linearPerLevel, linearUntil, perLevelAfter } = LEVEL_CURVE;
	let span: number = perLevelAfter;
	if (xp < linearUntil) {
		span = level <= 1 ? 2 * linearPerLevel : linearPerLevel;
	}
	return { into: xp - xpForLevel(level), level, span };
}

/** Level and 0..1 progress inside it (rounded to 4 dp). */
export function levelProgress(score: number): {
	level: number;
	progress: number;
} {
	const { into, level, span } = levelXp(score);
	return { level, progress: Math.round((into / span) * 10_000) / 10_000 };
}
