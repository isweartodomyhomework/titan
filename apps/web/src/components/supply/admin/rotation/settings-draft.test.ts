/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { SUPPLY_DROP_DEFAULTS } from "@hype/contracts/supply-drop";

import {
	readSettings,
	type SettingsDraft,
	settingsDraftOf,
} from "./settings-draft";

const draft = (): SettingsDraft => settingsDraftOf(SUPPLY_DROP_DEFAULTS);

describe("rotation settings draft", () => {
	test("the saved settings come back unchanged, prices as credits", () => {
		const d = draft();
		expect(d.rarities.Rare.floorPrice).toBe("89.99");
		expect(d.deals.maxItemPrice).toBe("999.99");
		expect(readSettings(d)).toEqual({
			errors: null,
			settings: SUPPLY_DROP_DEFAULTS,
		});
	});

	test("delivery days and gem floors: a blank floor sells for credits", () => {
		const d = draft();
		expect(d.rarities.Rare.gemFloor).toBe("");
		expect(d.rarities.Legendary.gemFloor).toBe("3000");
		expect(d.rarities.Holy.deliveryDays).toBe("7");
		expect(d.deals.highTierDeliveryDays).toBe("2");
		d.rarities.Legendary.gemFloor = " ";
		d.rarities.Epic.gemFloor = "1500";
		d.rarities.Mythic.deliveryDays = "6";
		d.deals.deliveryDays = "2";
		const read = readSettings(d);
		expect(read.settings?.rarities.Legendary.gemFloor).toBeNull();
		expect(read.settings?.rarities.Epic.gemFloor).toBe(1500);
		expect(read.settings?.rarities.Mythic.deliveryDays).toBe(6);
		expect(read.settings?.deals.deliveryDays).toBe(2);
	});

	test("delivery takes 1 to 7 days", () => {
		const d = draft();
		d.rarities.Rare.deliveryDays = "0";
		d.deals.highTierDeliveryDays = "8";
		d.rarities.Holy.gemFloor = "2.5";
		const errors = readSettings(d).errors ?? {};
		expect(errors["rarities.Rare.deliveryDays"]).toBe("Enter 1 or more.");
		expect(errors["deals.highTierDeliveryDays"]).toBe("Enter 7 or less.");
		expect(errors["rarities.Holy.gemFloor"]).toBe("Enter a whole number.");
	});

	test("credits typed by staff become cents", () => {
		const d = draft();
		d.rarities.Epic.floorPrice = "$1,250.5";
		d.deals.maxItemPrice = "20";
		const read = readSettings(d);
		expect(read.settings?.rarities.Epic.floorPrice).toBe(125_050);
		expect(read.settings?.deals.maxItemPrice).toBe(2000);
	});

	test("fields that are not numbers are named by path", () => {
		const d = draft();
		d.minCount = "four";
		d.rarities.Mythic.weight = "1.5";
		d.rarities.Rare.floorPrice = "0";
		d.deals.minStock = "";
		const read = readSettings(d);
		expect(read.settings).toBeNull();
		expect(read.errors).toMatchObject({
			"deals.minStock": "Enter a whole number.",
			minCount: "Enter a whole number.",
			"rarities.Mythic.weight": "Enter a whole number.",
			"rarities.Rare.floorPrice": "Enter credits above zero, like 49.99.",
		});
	});

	test("the schema's ranges and order checks, in the field's unit", () => {
		const d = draft();
		d.maxCount = "9";
		d.markupPercent = "50";
		d.deals.maxItemPrice = "2000000";
		d.deals.minDiscount = "17";
		const errors = readSettings(d).errors ?? {};
		expect(errors.maxCount).toBe("Enter 8 or less.");
		expect(errors.markupPercent).toBe("Enter 100 or more.");
		expect(errors["deals.minDiscount"]).toBe("Discounts go in steps of 5%");
		expect(errors["deals.maxItemPrice"]).toBe("Enter $1,000,000.00 or less.");
	});

	test("the fewest deals cannot be more than the most", () => {
		const d = draft();
		d.deals.minCount = "6";
		d.deals.maxCount = "4";
		expect(readSettings(d).errors).toEqual({
			"deals.minCount": "The fewest deals cannot be more than the most",
		});
	});

	test("the smallest drop cannot be larger than the largest", () => {
		const d = draft();
		d.minCount = "6";
		d.maxCount = "5";
		expect(readSettings(d).errors).toEqual({
			minCount: "The smallest drop cannot be larger than the largest",
		});
	});
});
