/** The season level a browser last saw, and whose it was. */
export interface SeenLevel {
	level: number;
	/** The player's Steam ID: a browser can be shared. */
	player: string;
	season: number;
}

/**
 * The level this player climbed from since `saved` was written, or null when
 * there is no climb to show: nothing saved yet, another player or season, the
 * same or a lower level, or a saved value that cannot be read.
 */
export function climbedFrom(
	saved: string | null,
	now: SeenLevel
): number | null {
	if (!saved) {
		return null;
	}
	let seen: Partial<SeenLevel> | null;
	try {
		seen = JSON.parse(saved);
	} catch {
		return null;
	}
	if (
		typeof seen?.level !== "number" ||
		seen.player !== now.player ||
		seen.season !== now.season
	) {
		return null;
	}
	return now.level > seen.level ? seen.level : null;
}
