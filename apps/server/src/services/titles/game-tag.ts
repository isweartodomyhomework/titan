// The title in the game snapshot (`profile.title`): the chat tag before the
// name and the XP bonus the boosts panel shows. The tag is the title the
// player wears (#945): the item in their Title slot, picked in Loadout >
// Title on the site or with !titles in game. Nothing is shown without one.
// The XP bonus comes from the titles they hold, worn or not.
//
// The Sponsor role title (#945) is account-wide on the site, but in game a
// sponsor is marked only on the server they sponsor, by titan-chat's
// "★ Sponsor" (bootstrap `sponsor.steamId`). Worn, it shows no game tag, so
// it never reads "Sponsor" on a server they do not sponsor (#1129).
import {
	REGION_OWNER_XP_BOOST_PCT,
	titleDef,
} from "@hype/contracts/titles-catalog";

import { logEvent } from "../../lib/request-log";
import { bumpRevs, revFromDate } from "../game/core/revs";

import { equippedTitleOf } from "./equipped";
import { findTitleDefinition } from "./grants";
import { currentHolders } from "./holders";

/** Role titles the game never shows as a tag (see the top of this file). */
const SITE_ONLY_TITLE_KEYS = ["sponsor"] as const;

export interface GameTitle {
	/** RRGGBB of the tag, "" without a title. */
	color: string;
	/** Text of the tag ("Gift Giver", "Admin"), "" without a title. */
	name: string;
	/** XP bonus in percent while holding it (0 = none). */
	xpBoostPct: number;
}

export const NO_GAME_TITLE: GameTitle = { color: "", name: "", xpBoostPct: 0 };

/**
 * Tell the game servers that these players' `profile` section changed (a
 * title was given, worn, taken off or taken away), so a connected player's
 * chat tag follows without a reconnect. Best effort: a failure is logged, and
 * the XP boost never depends on it (the server computes it per award).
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

/** XP bonus of the titles of the day or region this player holds now. */
async function heldBoostPct(userId: string, now: Date): Promise<number> {
	const mine = (await currentHolders(now)).filter(
		(row) => row.userId === userId && titleDef(row.titleId)
	);
	return Math.min(
		REGION_OWNER_XP_BOOST_PCT,
		mine.reduce((best, row) => Math.max(best, row.boostPct), 0)
	);
}

export async function gameTitleOf(
	userId: unknown,
	now: Date = new Date()
): Promise<GameTitle> {
	const key = String(userId);
	const [worn, xpBoostPct, siteOnly] = await Promise.all([
		equippedTitleOf(key),
		heldBoostPct(key, now),
		Promise.all(SITE_ONLY_TITLE_KEYS.map((k) => findTitleDefinition(k))),
	]);
	const shown =
		worn && !siteOnly.some((def) => def && String(def._id) === worn.itemId)
			? worn
			: null;
	return {
		color: shown?.gameColor ?? "",
		name: shown?.name ?? "",
		xpBoostPct,
	};
}
