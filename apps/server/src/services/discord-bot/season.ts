// What /season shows: the current season, its top players, and where the asker
// stands in it and in the running battle pass.
import { progressInLevel } from "@hype/game-contract";

import { getBattlepass, listCampaigns } from "../progression/battlepass";
import { LEVEL_BADGES } from "../progression/seasons/freeze";
import { seasonLeaderboard } from "../progression/seasons/leaderboard";
import { latestSeason, type SeasonLean } from "../progression/seasons/seasons";
import { standingOf } from "../progression/seasons/standing";
import { cached } from "../stats/cache";
import { type Asker, findAsker } from "./asker";
import type { SeasonView } from "./game-schemas";

const TOP = 5;
const CAMPAIGN_TTL_MS = 60_000;

type You = NonNullable<SeasonView["you"]>;

/** Slug and name of the battle pass running now. */
const runningCampaign = () =>
	cached("discord:campaign", CAMPAIGN_TTL_MS, async () => {
		const now = Date.now();
		const running = (await listCampaigns()).find(
			(c) => !c.ended && Date.parse(c.startsAt) <= now
		);
		return running ?? null;
	});

async function passOf(userId: string): Promise<You["pass"]> {
	const campaign = await runningCampaign();
	const pass = campaign ? await getBattlepass(campaign.slug, userId) : null;
	if (!(pass && pass.maxLevel > 0)) {
		return null;
	}
	const level = pass.progress?.level ?? 0;
	const next = pass.levels.find((l) => l.level > level && l.items.length > 0);
	const item = next?.items[0];
	return {
		level,
		maxLevel: pass.maxLevel,
		name: pass.campaign.name,
		nextReward:
			next && item
				? { image: item.image || null, level: next.level, name: item.name }
				: null,
	};
}

/** The lowest badge level above `level`. LEVEL_BADGES lists the highest first. */
const nextBadge = (level: number) => {
	const next = LEVEL_BADGES.filter((b) => b.level > level).at(-1);
	return next ? { level: next.level } : null;
};

async function you(season: SeasonLean, asker: Asker): Promise<You> {
	const [standing, pass] = await Promise.all([
		standingOf(season, { steamId: asker.steamId }),
		passOf(asker.userId),
	]);
	const xp = standing?.xp ?? 0;
	const { level, xpForNextLevel, xpIntoLevel } = progressInLevel(xp);
	return {
		level,
		name: asker.name,
		nextBadge: nextBadge(level),
		pass,
		private: asker.private,
		// 0: left out of the season standings by staff (no place).
		rank: standing?.rank || null,
		xp,
		xpForNextLevel,
		xpIntoLevel,
	};
}

export async function seasonView(
	discordId: string | undefined
): Promise<SeasonView> {
	const season = await latestSeason();
	if (!season) {
		return { season: null, top: [], you: null };
	}
	const [board, asker] = await Promise.all([
		seasonLeaderboard(season.number, null),
		findAsker(discordId),
	]);
	return {
		season: {
			active:
				season.status !== "frozen" && season.endsAt.getTime() > Date.now(),
			endsAt: season.endsAt.toISOString(),
			name: season.name,
			number: season.number,
		},
		top: (board?.items ?? []).slice(0, TOP).map((r) => ({
			countryCode: r.country?.code ?? null,
			level: r.level,
			name: r.player.name,
			rank: r.rank,
			xp: r.xp,
		})),
		you: asker ? await you(season, asker) : null,
	};
}
