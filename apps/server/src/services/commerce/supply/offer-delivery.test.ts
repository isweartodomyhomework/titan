// Supply Store delivery floor against the database: the one-time step that
// raises old offers to 1 day, and staff offers that cannot arrive sooner than
// a day or than their slowest item (create and edit).
import { describe, expect, test } from "bun:test";

import { mongoose, SupplyOfferModel } from "@hype/db";

import { makeItem, setupTestDb } from "../test-helpers";
import {
	DELIVERY_FLOOR_MIGRATION_ID,
	raiseDeliveryFloorOnce,
	resetDeliveryFloorMemo,
} from "./delivery-floor";
import { type CreateOfferInput, createOffer, updateOffer } from "./offer-admin";
import { makeOffer, offerOf } from "./supply-fixtures";

setupTestDb("supply-offer-delivery");

const staff = {
	actor: {
		id: String(new mongoose.Types.ObjectId()),
		name: "Staff",
		steamId: "76561198000000001",
	},
	isRoot: false,
};

const input = (
	items: CreateOfferInput["items"],
	deliveryHours: number
): CreateOfferInput => ({
	currency: "credits",
	deliveryHours,
	endsAt: null,
	exclusive: false,
	items,
	perPlayerLimit: null,
	pitch: "",
	price: 500,
	sort: 0,
	stockTotal: null,
	title: "Delivery test",
});

/** A shop hat (1 day) and a Legendary item the shop does not sell (4 days). */
async function bundle() {
	const hat = await makeItem({ name: "Shop hat", price: 1500 });
	const legendary = await makeItem({
		name: "Legend cry",
		price: 0,
		quality: "Legendary",
		type: "Death Cry",
	});
	return [
		{ itemId: hat, quantity: 1 },
		{ itemId: legendary, quantity: 1 },
	];
}

describe("one-time delivery floor", () => {
	test("raises offers below a day to 24 hours, once", async () => {
		const instant = await makeOffer({ deliveryHours: 0 });
		const hours = await makeOffer({ deliveryHours: 6 });
		const slow = await makeOffer({ deliveryHours: 48 });
		expect(await raiseDeliveryFloorOnce()).toEqual({ changed: 2 });
		expect((await offerOf(instant))?.deliveryHours).toBe(24);
		expect((await offerOf(hours))?.deliveryHours).toBe(24);
		expect((await offerOf(slow))?.deliveryHours).toBe(48);
		const marker = await mongoose.connection
			.collection("data_migrations")
			.findOne({ _id: DELIVERY_FLOOR_MIGRATION_ID as never });
		expect(marker?.changed).toBe(2);

		// Again in this process, and in a fresh one: nothing runs.
		await SupplyOfferModel.updateOne(
			{ _id: instant },
			{ $set: { deliveryHours: 0 } }
		);
		expect(await raiseDeliveryFloorOnce()).toBeNull();
		resetDeliveryFloorMemo();
		expect(await raiseDeliveryFloorOnce()).toBeNull();
		expect((await offerOf(instant))?.deliveryHours).toBe(0);
	});
});

describe("staff offers", () => {
	test("create: less than a day is refused", async () => {
		const hat = await makeItem({ name: "Plain hat", price: 1500 });
		await expect(
			createOffer(staff, input([{ itemId: hat, quantity: 1 }], 12))
		).rejects.toMatchObject({ code: "DELIVERY_TOO_SHORT", status: 400 });
		const offer = await createOffer(
			staff,
			input([{ itemId: hat, quantity: 1 }], 24)
		);
		expect(offer.deliveryHours).toBe(24);
	});

	test("create: a bundle takes at least the time of its slowest item", async () => {
		const items = await bundle();
		await expect(createOffer(staff, input(items, 48))).rejects.toMatchObject({
			code: "DELIVERY_TOO_SHORT",
			message: expect.stringContaining("96 hours (4 days)"),
		});
		const offer = await createOffer(staff, input(items, 96));
		expect(offer.deliveryHours).toBe(96);
	});

	test("edit: the same floor applies when the delivery time changes", async () => {
		const items = await bundle();
		const offer = await createOffer(staff, input(items, 120));
		await expect(
			updateOffer(staff, offer.id, { deliveryHours: 12 })
		).rejects.toMatchObject({ code: "DELIVERY_TOO_SHORT" });
		await expect(
			updateOffer(staff, offer.id, { deliveryHours: 48 })
		).rejects.toMatchObject({ code: "DELIVERY_TOO_SHORT" });
		expect((await offerOf(offer.id))?.deliveryHours).toBe(120);
		const edited = await updateOffer(staff, offer.id, { deliveryHours: 96 });
		expect(edited.deliveryHours).toBe(96);
		// Other edits do not check the delivery time again.
		const renamed = await updateOffer(staff, offer.id, { title: "Renamed" });
		expect(renamed.title).toBe("Renamed");
	});
});
