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
 * Level and 0..1 progress inside it (rounded to 4 dp). Level 1 spans
 * 0–1 999 XP because the curve's minimum level is 1.
 */
export function levelProgress(score: number): {
	level: number;
	progress: number;
} {
	const xp = Math.max(0, Math.floor(score || 0));
	const level = calculateLevel(xp);
	const { linearPerLevel, linearUntil, perLevelAfter } = LEVEL_CURVE;
	const start = xpForLevel(level);
	let span: number = perLevelAfter;
	if (xp <= linearUntil) {
		span = level <= 1 ? 2 * linearPerLevel : linearPerLevel;
	}
	const progress = Math.min(1, Math.max(0, (xp - start) / span));
	return { level, progress: Math.round(progress * 10_000) / 10_000 };
}
