// A private gift in the drops feed (#1061): the giver kept it off the feed.
// The gateway writes no row for it, the backfill skips its history entry, and
// the read side leaves out any row marked private. A normal gift still shows.
import { describe, expect, test } from "bun:test";
import type { DropRow } from "@hype/contracts/item-history";
import { ItemDropModel, ItemHistoryModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { giftRef } from "../birthday-gifts/common";
import { buyGiftCard } from "../commerce/shop";
import { parcelRef } from "../secret-santa/parcels";
import { listDrops } from "./drops-views";
import {
	backfillGiftDrops,
	type GiftHistoryEntry,
	planGiftDrops,
} from "./gift-drops-backfill";
import {
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	setupHistoryDb,
} from "./history-test-helpers";
import { unwrapFromParcel, wrapInParcel } from "./item-gateway-parcel";
import type { ItemRef } from "./item-history";

setupHistoryDb();

const { ObjectId } = mongoose.Types;

/** `giver` wraps `copyId` in a parcel `ref`, private or not, and it is delivered to `to`. */
async function sendParcel(
	giver: Player,
	to: Player,
	copyId: string,
	offFeed: boolean,
	ref: ItemRef = parcelRef(new ObjectId())
) {
	await withTransaction(async (session) => {
		const wrapped = await wrapInParcel(giver.userId, [copyId], ref, session);
		if (!wrapped) {
			throw new Error("not wrapped");
		}
		await unwrapFromParcel(wrapped, giver.userId, to, ref, session, {
			offFeed,
		});
	});
}

/** `buyer` sends `friend` a $5 gift card from the shop, private or not. */
async function sendGiftCard(buyer: Player, friend: Player, offFeed: boolean) {
	const card = await makeStoreItem({
		function: "Item_Gift5",
		name: "$5 Gift Card",
		price: 500,
		quality: "Common",
	});
	await buyGiftCard(
		buyer.userId,
		String(card._id),
		String(friend.userId),
		crypto.randomUUID(),
		offFeed
	);
}

/** A gift row as "giver > player: via". */
const giftText = (row: DropRow) =>
	`${row.gift?.giver?.name ?? "-"} > ${row.player.name}: ${row.gift?.via}`;

/** The feed's gift rows, newest first. */
const feedGifts = async () =>
	(await listDrops({ how: "gift" }, { limit: 30 })).items.map(giftText);

const giftRows = () => ItemDropModel.countDocuments({ how: "gift" });

describe("a private gift writes no feed row", () => {
	test("a Secret Santa parcel and a birthday gift", async () => {
		const santa = await makePlayer("santa");
		const kid = await makePlayer("kid");
		const hat = await makeStoreItem({ quality: "Common" });
		const first = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, first.id, true);
		const second = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, second.id, true, giftRef(new ObjectId()));

		expect(await giftRows()).toBe(0);
		expect(await feedGifts()).toEqual([]);
		// The history entries say so, for the backfill.
		const entries = await ItemHistoryModel.find({ event: "traded" }).lean();
		expect(entries.map((entry) => entry.offFeed)).toEqual([true, true]);
	});

	test("a shop gift", async () => {
		const buyer = await makePlayer("buyer", { credits: 10_000 });
		const friend = await makePlayer("friend");
		await sendGiftCard(buyer, friend, true);

		expect(await giftRows()).toBe(0);
		expect(await feedGifts()).toEqual([]);
		const created = await ItemHistoryModel.findOne({
			event: "created",
			origin: "gift",
		}).lean();
		expect(created?.offFeed).toBe(true);
	});

	test("a normal gift still shows", async () => {
		const buyer = await makePlayer("buyer", { credits: 10_000 });
		const friend = await makePlayer("friend");
		const hat = await makeStoreItem({ quality: "Common" });
		const copy = await giveCopy(buyer, hat._id);
		await sendParcel(buyer, friend, copy.id, false);
		await sendGiftCard(buyer, friend, false);

		expect(await feedGifts()).toEqual([
			"buyer > friend: shop",
			"buyer > friend: secret-santa",
		]);
		const entries = await ItemHistoryModel.find({
			event: { $in: ["created", "traded"] },
			offFeed: true,
		}).lean();
		expect(entries).toEqual([]);
	});

	test("the feed leaves out a row marked private", async () => {
		const santa = await makePlayer("santa");
		const kid = await makePlayer("kid");
		const hat = await makeStoreItem({ quality: "Common" });
		const copy = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, copy.id, false);
		expect(await feedGifts()).toEqual(["santa > kid: secret-santa"]);

		await ItemDropModel.updateMany(
			{ how: "gift" },
			{ $set: { offFeed: true } }
		);
		expect(await feedGifts()).toEqual([]);
	});
});

describe("the backfill skips a private gift", () => {
	test("only the normal gift gets a row", async () => {
		const santa = await makePlayer("santa");
		const kid = await makePlayer("kid");
		const hat = await makeStoreItem({ quality: "Common" });
		const shown = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, shown.id, false);
		const hidden = await giveCopy(santa, hat._id);
		await sendParcel(santa, kid, hidden.id, true);
		// As before the gateway wrote gift rows.
		await ItemDropModel.deleteMany({ how: "gift" });

		expect(await backfillGiftDrops()).toEqual({ entries: 1, written: 1 });
		const rows = await ItemDropModel.find({ how: "gift" }).lean();
		expect(rows.map((row) => row.serial)).toEqual([shown.serial]);
		expect(await feedGifts()).toEqual(["santa > kid: secret-santa"]);
	});

	test("the planner gives a private entry no row", () => {
		const entry: GiftHistoryEntry = {
			_id: new ObjectId(),
			at: new Date("2026-12-01T12:00:00.000Z"),
			event: "traded",
			fromUserId: new ObjectId(),
			itemId: new ObjectId(),
			seq: 1,
			serial: 7,
			toUserId: new ObjectId(),
			via: "secretsanta",
		};
		const common = () => "Common";
		expect(planGiftDrops([entry], common)).toHaveLength(1);
		expect(planGiftDrops([{ ...entry, offFeed: true }], common)).toEqual([]);
	});
});
