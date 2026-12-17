// The title in the game snapshot (`profile.title`): the chat tag before the
// name and the XP bonus the boosts panel shows. One tag at most: the
// highest-priority title, like the chip on the website, else Contributor
// (or Contributor first, when that is what the player picked).
import {
	CONTRIBUTOR_NAME,
	CONTRIBUTOR_TAG_COLOR,
	type ContributorTitleMode,
	contributorTitleMode,
} from "@hype/contracts/linked-accounts";
import {
	REGION_OWNER_XP_BOOST_PCT,
	TITLE_TONE_HEX,
	titleDef,
} from "@hype/contracts/titles-catalog";

import { AccountModel, mongoose } from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { bumpRevs, revFromDate } from "../game/core/revs";

import { currentHolders } from "./holders";

export interface GameTitle {
	/** RRGGBB of the tag, "" without a title. */
	color: string;
	/** Text of the tag ("Gift Giver", "SEA Owner"), "" without a title. */
	name: string;
	/** XP bonus in percent while holding it (0 = none). */
	xpBoostPct: number;
}

export const NO_GAME_TITLE: GameTitle = { color: "", name: "", xpBoostPct: 0 };

/**
 * Tell the game servers that these players' `profile` section changed (a
 * title was given, moved on or was taken away), so a connected player's chat
 * tag follows without a reconnect. Best effort: a failure is logged, and the
 * XP boost never depends on it (the server computes it per award).
 */
export async function refreshGameTitles(
	steamIds: Iterable<string | null | undefined>,
	now: Date = new Date()
): Promise<void> {
	const unique = [...new Set([...steamIds].filter(Boolean))] as string[];
	const rev = revFromDate(now);
	await Promise.all(
		unique.map((steamId) =>
			bumpRevs(steamId, ["profile"], rev).catch((error: unknown) => {
				logEvent("warn", { action: "titles.rev_bump_failed" }, error);
			})
		)
	);
}

/**
 * The Contributor tag (services/github/contributors.ts), for a player who
 * holds no title of the day or region: titles are won for a while, so they
 * show first. No XP bonus.
 */
export const CONTRIBUTOR_GAME_TITLE: GameTitle = {
	color: CONTRIBUTOR_TAG_COLOR,
	name: CONTRIBUTOR_NAME,
	xpBoostPct: 0,
};

/**
 * How this player wears the Contributor title, null when they are not a
 * Contributor (no linked GitHub account with commits in titantf).
 */
async function contributorModeOf(
	userId: string
): Promise<ContributorTitleMode | null> {
	if (!mongoose.isValidObjectId(userId)) {
		return null;
	}
	const row = await AccountModel.findOne({
		"contributions.0": { $exists: true },
		providerId: "github",
		userId: new mongoose.Types.ObjectId(userId),
	})
		.select({ contributorTitle: 1 })
		.lean();
	return row ? contributorTitleMode(row.contributorTitle) : null;
}

export async function gameTitleOf(
	userId: unknown,
	now: Date = new Date()
): Promise<GameTitle> {
	const key = String(userId);
	const mine = (await currentHolders(now)).filter((row) => row.userId === key);
	const top = mine.map((row) => titleDef(row.titleId)).find(Boolean);
	const mode = await contributorModeOf(key);
	// The XP bonus of a won title stays whichever tag is worn.
	const xpBoostPct = top
		? Math.min(
				REGION_OWNER_XP_BOOST_PCT,
				mine.reduce((best, row) => Math.max(best, row.boostPct), 0)
			)
		: 0;
	if (mode === "always" || (mode === "auto" && !top)) {
		return { ...CONTRIBUTOR_GAME_TITLE, xpBoostPct };
	}
	if (!top) {
		return NO_GAME_TITLE;
	}
	return { color: TITLE_TONE_HEX[top.tone], name: top.name, xpBoostPct };
}
