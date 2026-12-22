// Why a game event created an item: maps the reward kernel's `reason` to the
// cause the item history and the drops feed record, and names the server
// and map the event came from.
import type { ItemGiftVia } from "@hype/contracts/item-origin";
import { GameInstallModel } from "@hype/db";

import type { CauseServer, ItemCause } from "../../inventory";
import type { FoundVia } from "./found";
import type { EventCtx } from "./registry";
import type { ObjectId } from "./types";

type Origin = ItemCause["origin"];

/**
 * First match wins. `origin` decides the feed: drop and event are server
 * drops, chest is an unbox, reward is a reward (contracts, quests, missions,
 * battle pass, challenges, level ups, weekly play time).
 */
const REASON_RULES: readonly [RegExp, Origin, string][] = [
	[/^loot:/, "drop", "loot"],
	[/^Item_StackOfChests$/, "drop", "stack-of-chests"],
	[/^Item_BasketOfEggs$/, "drop", "basket-of-eggs"],
	[/^Item_Giftapult$/, "drop", "giftapult"],
	[/^Item_GiftWrap$/, "drop", "gift_wrap"],
	[/Fragment/, "chest", "fragment"],
	[/^contracts?\./, "reward", "contract"],
	[/^quests?\./, "reward", "quest"],
	[/^missions?\./, "reward", "mission"],
	[/^battlepass\./, "reward", "battlepass"],
	[/^challenges\./, "reward", "challenge"],
	[/^levelUp$/, "reward", "level-up"],
	[/^weekly-/, "reward", "weekly-playtime"],
	[/^(playtime|timePlayed)$/, "drop", "playtime"],
	[/^chest$/, "reward", "reward-chest"],
	[/boss|seasonal/i, "event", "boss"],
];

/** A reason nobody mapped is a reward of the event that granted it. */
export function classifyGameReason(reason: string): {
	activity: string;
	origin: Origin;
} {
	for (const [test, origin, activity] of REASON_RULES) {
		if (test.test(reason)) {
			return { activity, origin };
		}
	}
	return { activity: "game", origin: "reward" };
}

const servers = new WeakMap<EventCtx, Promise<CauseServer>>();

/** The calling server with the map its install last reported (one read per event). */
export function causeServer(ctx: EventCtx): Promise<CauseServer> {
	let server = servers.get(ctx);
	if (!server) {
		server = GameInstallModel.findOne(
			{ installId: ctx.install.installId },
			{ map: 1 },
			{ session: ctx.session }
		)
			.lean<{ map?: string }>()
			.then((install) => ({
				id: ctx.server._id,
				map: install?.map ?? "",
				name: ctx.server.name,
			}));
		servers.set(ctx, server);
	}
	return server;
}

/** Grant reasons that hand items to other players, by how they gave them. */
const GIFT_VIA_BY_REASON: ReadonlyMap<string, ItemGiftVia> = new Map([
	["Item_BasketOfEggs", "basket-of-eggs"],
	["Item_StackOfChests", "stack-of-chests"],
	// #1351: a Giftapult fired at someone, a Gift Wrap present unwrapped.
	["Item_Giftapult", "giftapult"],
	["Item_GiftWrap", "gift_wrap"],
]);

/**
 * The cause of an item the reward kernel grants for `reason`. An item that
 * `found` says another player gave (a Basket of Eggs or Stack of Chests
 * used by someone else, #1106) is that player's gift: the copy carries the
 * gift origin and the drops feed shows it as a gift, not as a drop.
 */
export async function gameItemCause(
	ctx: EventCtx,
	reason: string,
	sourceItemId?: ObjectId | string,
	found?: FoundVia
): Promise<ItemCause> {
	const giverId = found?.method === "gift" ? found.from?.userId : null;
	const via = GIFT_VIA_BY_REASON.get(reason);
	return {
		...classifyGameReason(reason),
		...(giverId && via
			? { actorId: giverId, giftVia: via, origin: "gift" as const }
			: {}),
		ref: { id: ctx.gameEventId, type: "GameEvent" },
		server: await causeServer(ctx),
		...(sourceItemId ? { sourceItemId } : {}),
	};
}
