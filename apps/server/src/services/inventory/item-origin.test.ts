// The gift origin of a copy (#1053): every way a player is given an item
// (shop gift, staff grant, Secret Santa, birthday gift, giveaway) marks the
// copy, the mark stays through trades, the market and game holds, and the
// backfill reads the same mark off the item history.
import { describe, expect, test } from "bun:test";
import { BankItemModel, InventoryItemModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { giftRef } from "../birthday-gifts/common";
import { buyGiftCard, buyItem } from "../commerce/shop";
import { buyListing, createListing } from "../market/listings";
import { acceptOffer } from "../market/trades";
import { parcelRef } from "../secret-santa/parcels";
import {
	actor,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	rowIdOf,
	sendTrade,
	serialOfRow,
	setupHistoryDb,
} from "./history-test-helpers";
import { awardHeldItems, holdItems } from "./holds";
import { unwrapFromParcel, wrapInParcel } from "./item-gateway-parcel";
import type { ItemRef } from "./item-history";
import { type OriginHistoryEntry, originFromHistory } from "./item-origin";
import {
	backfillItemOrigins,
	ITEM_ORIGIN_BACKFILL_ID,
	planItemOrigins,
} from "./item-origin-backfill";
import { grantTitanium } from "./titanium";

setupHistoryDb();

interface OriginLean {
	at: Date;
	giverId?: mongoose.Types.ObjectId;
	kind: string;
	via?: string;
}

const originOf = async (serial: number): Promise<OriginLean | null> => {
	const query = InventoryItemModel.findOne({ serial }, { origin: 1 });
	const row = await query.lean<{ origin?: OriginLean }>();
	return row?.origin ?? null;
};

const expectOrigin = async (
	serial: number,
	kind: string,
	via: string,
	giver: Player
) => {
	const origin = await originOf(serial);
	expect(origin).toMatchObject({ kind, via });
	expect(String(origin?.giverId)).toBe(String(giver.userId));
	expect(origin?.at).toBeInstanceOf(Date);
};

const holdRef = (refType: string) => ({
	refId: new mongoose.Types.ObjectId(),
	refType,
});

/** A new Secret Santa parcel. */
const santaParcel = (): ItemRef => parcelRef(new mongoose.Types.ObjectId());

/** `giver` wraps `copyId` in a parcel `ref` and it is delivered to `to`. */
async function sendParcel(
	giver: Player,
	to: Player,
	copyId: string,
	ref: ItemRef = santaParcel()
) {
	await withTransaction(async (session) => {
		const wrapped = await wrapInParcel(giver.userId, [copyId], ref, session);
		if (!wrapped) {
			throw new Error("not wrapped");
		}
		await unwrapFromParcel(wrapped, giver.userId, to, ref, session);
	});
}

describe("grant paths mark the copy", () => {
	test("a shop gift is a gift from the buyer; an own purchase has no origin", async () => {
		const buyer = await makePlayer("buyer", { credits: 10_000 });
		const friend = await makePlayer("friend");
		const hat = await makeStoreItem({ price: 500 });
		const card = await makeStoreItem({
			function: "Item_Gift5",
			name: "$5 Gift Card",
			price: 500,
		});
		await buyItem(buyer.userId, String(hat._id), crypto.randomUUID());
		const own = await InventoryItemModel.findOne({ itemId: hat._id }).lean();
		expect(own?.origin ?? null).toBeNull();

		await buyGiftCard(
			buyer.userId,
			String(card._id),
			String(friend.userId),
			crypto.randomUUID()
		);
		const gift = await InventoryItemModel.findOne({ itemId: card._id }).lean();
		await expectOrigin(gift?.serial as number, "gift", "shop", buyer);
	});

	test("a staff grant is a staff grant from the staff member", async () => {
		const staff = await makePlayer("admin");
		const player = await makePlayer("lucky");
		const base = await makeStoreItem({ quality: "Legendary" });
		const res = await grantTitanium(
			{ name: staff.name, steamId: staff.steamId, userId: staff.userId },
			player as never,
			base._id
		);
		await expectOrigin(
			await serialOfRow(res.inventoryId),
			"staff-grant",
			"staff",
			staff
		);
	});

	test("a Secret Santa delivery is a gift from the Santa; a returned parcel is not", async () => {
		const santa = await makePlayer("santa");
		const kid = await makePlayer("kid");
		const hat = await makeStoreItem();
		const sent = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, sent.id);
		await expectOrigin(sent.serial, "gift", "secret-santa", santa);

		const kept = await giveCopy(santa, hat._id);
		await sendParcel(santa, santa, kept.id);
		expect(await originOf(kept.serial)).toBeNull();
	});

	test("an opened birthday gift is a gift from the sender", async () => {
		const sender = await makePlayer("sender");
		const birthday = await makePlayer("birthday");
		const hat = await makeStoreItem();
		const copy = await giveCopy(sender, hat._id);
		const ref = giftRef(new mongoose.Types.ObjectId());
		await sendParcel(sender, birthday, copy.id, ref);
		await expectOrigin(copy.serial, "gift", "birthday", sender);
	});

	test("a giveaway prize is from the host; a coinflip win is no gift", async () => {
		const host = await makePlayer("host");
		const winner = await makePlayer("winner");
		const hat = await makeStoreItem();
		const prize = await giveCopy(host, hat._id);
		const giveaway = holdRef("Giveaway");
		await withTransaction(async (session) => {
			await holdItems(host.userId, [prize.id], giveaway, session);
			await awardHeldItems(giveaway, winner, session);
		});
		await expectOrigin(prize.serial, "giveaway", "giveaway", host);

		const stake = await giveCopy(host, hat._id);
		const flip = holdRef("Coinflip");
		await withTransaction(async (session) => {
			await holdItems(host.userId, [stake.id], flip, session);
			await awardHeldItems(flip, winner, session);
		});
		expect(await originOf(stake.serial)).toBeNull();
	});
});

describe("the origin stays with the copy", () => {
	test("through a trade, a market sale and a game a later owner wins", async () => {
		const santa = await makePlayer("santa");
		const kid = await makePlayer("kid");
		const trader = await makePlayer("trader");
		const buyer = await makePlayer("buyer", { credits: 5000 });
		const hat = await makeStoreItem({ price: 1000 });
		const copy = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, copy.id);
		const given = await originOf(copy.serial);

		const offer = await sendTrade(kid, trader, [await rowIdOf(copy.serial)]);
		await acceptOffer(actor(trader), offer);
		expect(await originOf(copy.serial)).toEqual(given);

		const listing = await createListing(
			actor(trader),
			await rowIdOf(copy.serial),
			410
		);
		await buyListing(actor(buyer), listing.id);
		expect(await originOf(copy.serial)).toEqual(given);

		const flip = holdRef("Coinflip");
		const rowId = await rowIdOf(copy.serial);
		await withTransaction(async (session) => {
			await holdItems(buyer.userId, [rowId], flip, session);
			const query = { serial: copy.serial };
			const held = await BankItemModel.findOne(query, null, { session }).lean();
			expect(held?.origin).toEqual(given as never);
			await awardHeldItems(flip, kid, session);
		});
		expect(await originOf(copy.serial)).toEqual(given);
	});
});

describe("rules", () => {
	const user = () => new mongoose.Types.ObjectId();
	const at = (day: number) => new Date(Date.UTC(2026, 11, day));
	const only = (entry: Omit<OriginHistoryEntry, "at" | "seq">) =>
		originFromHistory([{ at: at(1), seq: 0, ...entry }]);

	test("the latest gift, giveaway prize or staff grant wins; other moves keep it", () => {
		const santa = user();
		const host = user();
		const history = [
			{ at: at(1), event: "created", origin: "chest", seq: 0 },
			{
				at: at(2),
				event: "traded",
				fromUserId: santa,
				seq: 1,
				via: "secretsanta",
			},
			{ at: at(3), event: "traded", fromUserId: user(), seq: 2 },
			{ at: at(4), event: "won", fromUserId: host, seq: 3, via: "giveaway" },
			{ at: at(5), event: "won", fromUserId: user(), seq: 4, via: "coinflip" },
		];
		expect(originFromHistory(history)).toEqual({
			at: at(4),
			giverId: host,
			kind: "giveaway",
			via: "giveaway",
		});
		expect(originFromHistory(history.slice(0, 3))).toMatchObject({
			giverId: santa,
			kind: "gift",
			via: "secret-santa",
		});
		expect(originFromHistory(history.slice(0, 1))).toBeNull();
	});

	test("created gifts and staff grants name the actor; unknown parcels are no gift", () => {
		const buyer = user();
		expect(
			only({ actorId: buyer, event: "created", origin: "gift" })
		).toMatchObject({ giverId: buyer, kind: "gift", via: "shop" });
		// How it was given rides on the entry (#1106); a via that names no
		// way of giving is a shop gift.
		expect(
			only({
				actorId: buyer,
				event: "created",
				origin: "gift",
				via: "basket-of-eggs",
			})
		).toMatchObject({ giverId: buyer, kind: "gift", via: "basket-of-eggs" });
		expect(
			only({ actorId: buyer, event: "created", origin: "gift", via: "x" })
		).toMatchObject({ kind: "gift", via: "shop" });
		expect(
			only({ actorId: buyer, event: "created", origin: "staff" })
		).toMatchObject({ kind: "staff-grant", via: "staff" });
		expect(
			only({ event: "traded", fromUserId: buyer, via: "listing" })
		).toBeNull();
	});

	test("the planner groups entries by serial and skips copies never given", () => {
		const giver = user();
		const plan = planItemOrigins([
			{ at: at(1), event: "created", origin: "drop", seq: 0, serial: 7 },
			{ at: at(2), event: "created", origin: "drop", seq: 0, serial: 8 },
			{
				at: at(3),
				event: "traded",
				fromUserId: giver,
				seq: 1,
				serial: 8,
				via: "birthdaygift",
			},
		]);
		expect([...plan.keys()]).toEqual([8]);
		expect(plan.get(8)).toMatchObject({ kind: "gift", via: "birthday" });
	});
});

describe("backfill", () => {
	test("marks copies given before the gateway wrote it, once, and nothing else", async () => {
		const santa = await makePlayer("santa");
		const kid = await makePlayer("kid");
		const host = await makePlayer("host");
		const hat = await makeStoreItem();
		const gift = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, gift.id);
		const prize = await giveCopy(host, hat._id);
		const giveaway = holdRef("Giveaway");
		await withTransaction(async (session) => {
			await holdItems(host.userId, [prize.id], giveaway, session);
			await awardHeldItems(giveaway, kid, session);
		});
		const plain = await giveCopy(kid, hat._id);
		const santaGift = await originOf(gift.serial);
		// As before the gateway wrote it.
		await InventoryItemModel.updateMany(
			{},
			{ $unset: { origin: 1 } },
			{ timestamps: false }
		);
		const before = await InventoryItemModel.findOne({
			serial: plain.serial,
		}).lean();

		expect(await backfillItemOrigins({ dryRun: true })).toMatchObject({
			inventory: 2,
			serials: 2,
		});
		expect(await originOf(gift.serial)).toBeNull();

		expect(await backfillItemOrigins()).toEqual({
			held: 0,
			inventory: 2,
			serials: 2,
		});
		const gotGift = await originOf(gift.serial);
		expect(gotGift).toMatchObject({ kind: "gift", via: "secret-santa" });
		expect(String(gotGift?.giverId)).toBe(String(santaGift?.giverId));
		const gotPrize = await originOf(prize.serial);
		expect(gotPrize).toMatchObject({ kind: "giveaway", via: "giveaway" });
		expect(String(gotPrize?.giverId)).toBe(String(host.userId));
		const after = await InventoryItemModel.findOne({
			serial: plain.serial,
		}).lean();
		expect(after).toEqual(before as never);

		// Done: the marker makes the next run a no-op.
		const marker = await mongoose.connection
			.collection("data_migrations")
			.findOne({ _id: ITEM_ORIGIN_BACKFILL_ID as never });
		expect(marker).toMatchObject({ changed: 2 });
		expect(await backfillItemOrigins()).toBeNull();
	});

	test("an origin the gateway already wrote is left alone", async () => {
		const santa = await makePlayer("santa");
		const kid = await makePlayer("kid");
		const hat = await makeStoreItem();
		const gift = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, gift.id);
		const written = await originOf(gift.serial);
		expect(await backfillItemOrigins()).toEqual({
			held: 0,
			inventory: 0,
			serials: 1,
		});
		expect(await originOf(gift.serial)).toEqual(written);
	});
});
