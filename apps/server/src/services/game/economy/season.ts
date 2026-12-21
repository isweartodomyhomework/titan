// Snapshot section `season`: the latest season and the player's season XP
// and level. Deterministic on the database: the season is the latest season
// document (not the wall clock), the XP its `season_players` row.
import { SeasonPlayerModel } from "@hype/db";
import {
	progressInLevel,
	type SeasonSection,
	SeasonSectionSchema,
} from "@hype/game-contract";

import { latestSeason } from "../../progression/seasons/seasons";

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

export async function loadSeasonSection(
	steamId: string
): Promise<SeasonSection | null> {
	const season = await latestSeason();
	if (!season) {
		return null;
	}
	const [row, past] = await Promise.all([
		SeasonPlayerModel.findOne(
			{ season: season.number, steamId },
			{ _id: 0, xp: 1 }
		).lean<{ xp?: number }>(),
		// Season XP before this season (#1323): only then is the season level
		// shown beside the career level.
		SeasonPlayerModel.exists({
			season: { $lt: season.number },
			steamId,
			xp: { $gt: 0 },
		}),
	]);
	const xp = Math.max(0, Math.floor(row?.xp ?? 0));
	const p = progressInLevel(xp);
	return SeasonSectionSchema.parse({
		endsAt: unix(season.endsAt),
		level: p.level,
		number: season.number,
		past: past !== null,
		xp,
		xpForNextLevel: p.xpForNextLevel,
		xpIntoLevel: p.xpIntoLevel,
	});
}
