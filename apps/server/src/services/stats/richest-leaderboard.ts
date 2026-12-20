// Richest board (#107): players by net worth, the in-game `!networth` figure
// (credits plus the store value of every item they own, in cents).
//
// Working out everyone's net worth would price every inventory in the game,
// so the board reads a bounded set of candidates:
// - the CANDIDATES players with the most credits (Profile {credits} sort), and
// - the CANDIDATES players whose items are worth the most (one aggregate over
//   the priced inventory rows, the same item pricing as `!networth`).
// A player outside both lists has less credits than the last of the first
// list and less item value than the last of the second, so the board is exact
// as long as the 25th net worth is at least the sum of those two edges; with
// 500 a side that holds by a wide margin. Each shown figure is then
// `netWorth()` itself (services/game/economy/reads.ts), so the board and
// `!networth` never disagree.
//
// Players who keep their profile or their inventory private are left out.
// The board is worked out at most once per 10 minutes. Profile has no
// {credits} index: the credits side is one top-k sort of the profiles.
import type { RichestLeaderboard, RichestRow } from "@hype/contracts/stats";
import {
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { netWorth } from "../game/economy/reads";
import {
	addNameTags,
	PLAYER_PROJECTION,
	type ProfileLean,
	playerRef,
} from "./player-ref";

/** The board is worked out at most once per this long (the route caches it). */
export const RICHEST_CACHE_MS = 10 * 60_000;
/** Candidates read from each side (most credits, most item value). */
export const CANDIDATES = 500;
/** Rows on the board. */
export const RICHEST_ROWS = 25;
/** Best candidates priced exactly with `netWorth()` (some slack for ties). */
const PRICED = RICHEST_ROWS * 2;

/** Players who show nothing to others: private profile or private inventory. */
export const PUBLIC_WEALTH = {
	"settings.privateInventory": { $ne: true },
	"settings.privateProfile": { $ne: true },
} as const;

type UserId = mongoose.Types.ObjectId;

const toObjectId = (id: string): UserId => new mongoose.Types.ObjectId(id);

/**
 * Store value (cents, before rounding) of the items of each user, the most
 * first. The pricing is `!networth`'s: quantity per item times the store
 * price (no price = 0). `match` narrows the rows read.
 */
async function itemValues(
	match: Record<string, unknown>,
	limit?: number
): Promise<Map<string, number>> {
	const pipeline: mongoose.PipelineStage[] = [
		{ $match: match },
		{
			$group: {
				_id: { item: "$itemId", user: "$userId" },
				quantity: { $sum: "$quantity" },
			},
		},
		{
			$lookup: {
				as: "item",
				foreignField: "_id",
				from: "store_items",
				localField: "_id.item",
			},
		},
		{ $unwind: "$item" },
		{
			$group: {
				_id: "$_id.user",
				cents: {
					$sum: { $multiply: ["$quantity", { $ifNull: ["$item.price", 0] }] },
				},
			},
		},
		{ $sort: { cents: -1, _id: 1 } },
	];
	if (limit !== undefined) {
		pipeline.push({ $limit: limit });
	}
	const rows = await InventoryItemModel.aggregate<{
		_id: UserId;
		cents: number;
	}>(pipeline).allowDiskUse(true);
	return new Map(rows.map((r) => [String(r._id), r.cents]));
}

/** Ids of the store items that have a price (the rest add nothing). */
async function pricedItemIds(): Promise<UserId[]> {
	const items = await StoreItemModel.find({ price: { $gt: 0 } }, { _id: 1 })
		.sort({ price: 1, _id: 1 })
		.lean<{ _id: UserId }[]>();
	return items.map((i) => i._id);
}

interface Candidate {
	credits: number;
	items: number;
	profile: ProfileLean;
}

/** Board order: more net worth first, then the lower steamId. */
export function byNetWorth(
	a: { steamId: string; totalCents: number },
	b: { steamId: string; totalCents: number }
): number {
	if (a.totalCents !== b.totalCents) {
		return b.totalCents - a.totalCents;
	}
	if (a.steamId === b.steamId) {
		return 0;
	}
	return a.steamId < b.steamId ? -1 : 1;
}

/** The candidates (see the top of the file) with their credits and item value. */
async function candidates(): Promise<Candidate[]> {
	const priced = await pricedItemIds();
	const [byCredits, byItems] = await Promise.all([
		ProfileModel.find({ ...PUBLIC_WEALTH, credits: { $gt: 0 } })
			.sort([
				["credits", -1],
				["_id", 1],
			])
			.limit(CANDIDATES)
			.select({ ...PLAYER_PROJECTION, credits: 1 })
			.lean<ProfileLean[]>(),
		priced.length > 0
			? itemValues({ itemId: { $in: priced } }, CANDIDATES * 2)
			: new Map<string, number>(),
	]);
	// The item list is read before the privacy filter, so it takes twice the
	// candidates: the private ones are dropped here.
	const itemOwners = await ProfileModel.find({
		...PUBLIC_WEALTH,
		userId: { $in: [...byItems.keys()].map((id) => toObjectId(id)) },
	})
		.select({ ...PLAYER_PROJECTION, credits: 1 })
		.lean<ProfileLean[]>();
	const kept = itemOwners
		.sort(
			(a, b) =>
				(byItems.get(String(b.userId)) ?? 0) -
				(byItems.get(String(a.userId)) ?? 0)
		)
		.slice(0, CANDIDATES);
	const all = new Map<string, ProfileLean>();
	for (const p of [...byCredits, ...kept]) {
		all.set(String(p.userId), p);
	}
	// Item value of the credit-side players the item list did not cover.
	const missing = [...all.keys()].filter((id) => !byItems.has(id));
	const more =
		missing.length > 0 && priced.length > 0
			? await itemValues({
					itemId: { $in: priced },
					userId: { $in: missing.map((id) => toObjectId(id)) },
				})
			: new Map<string, number>();
	return [...all.values()].map((profile) => {
		const id = String(profile.userId);
		return {
			credits: profile.credits ?? 0,
			items: byItems.get(id) ?? more.get(id) ?? 0,
			profile,
		};
	});
}

/** Works the board out (uncached). */
export async function computeRichest(
	now = new Date()
): Promise<RichestLeaderboard> {
	const best = (await candidates())
		.map((c) => ({
			profile: c.profile,
			steamId: c.profile.steamId,
			totalCents: c.credits + Math.round(c.items),
		}))
		.sort(byNetWorth)
		.slice(0, PRICED);
	const worths = await Promise.all(best.map((c) => netWorth(c.steamId)));
	const rows: { profile: ProfileLean; row: RichestRow }[] = [];
	best.forEach((c, i) => {
		const worth = worths[i];
		if (worth) {
			rows.push({
				profile: c.profile,
				row: {
					creditsCents: worth.creditsCents,
					itemsCents: worth.itemsCents,
					player: playerRef(c.profile),
					rank: 0,
					totalCents: worth.totalCents,
				},
			});
		}
	});
	const top = rows
		.sort((a, b) =>
			byNetWorth(
				{ steamId: a.profile.steamId, totalCents: a.row.totalCents },
				{ steamId: b.profile.steamId, totalCents: b.row.totalCents }
			)
		)
		.slice(0, RICHEST_ROWS);
	top.forEach((r, i) => {
		r.row.rank = i + 1;
	});
	await addNameTags(
		top.map((r) => ({ player: r.row.player, profile: r.profile }))
	);
	return { computedAt: now.toISOString(), items: top.map((r) => r.row) };
}
