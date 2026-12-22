/**
 * When a season level shows beside the career level (#1323), on the website
 * (the level chips of profiles, hover cards and the account menu) and in game
 * (include/titan/level.inc `TitanLevel_ReadSeason`, which applies the same
 * rule to the snapshot's `season.past`).
 *
 * Nobody played a season before Season 1, so until a player has season XP in
 * a season before the running one, their season XP is the same XP as their
 * career and the season level only repeats the career level. Such a player
 * shows the career level alone; the season level appears once they have a
 * past season. The season pages themselves (the board, the hub) still show
 * season levels: there they are the subject, not a repeat.
 */
export interface SeasonLevelShownInput {
	/** Season XP in a season before the running one. */
	pastSeason?: boolean | null;
	/** Level in the running season; null or below 1 for none. */
	season: number | null | undefined;
}

/** True when the season level is shown beside the career level. */
export function seasonLevelShown({
	pastSeason,
	season,
}: SeasonLevelShownInput): boolean {
	return typeof season === "number" && season >= 1 && Boolean(pastSeason);
}

/**
 * A past season among a player's season standings: one before the running
 * season `current` (null: none running, so every standing is past) with XP.
 */
export function hasPastSeason(
	standings: readonly { season: number; xp: number }[],
	current: number | null
): boolean {
	return standings.some(
		(s) => s.xp > 0 && (current === null || s.season < current)
	);
}
