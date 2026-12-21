import { describe, expect, test } from "bun:test";

import {
	BUILDING_TITLE_ITEM_TYPE,
	BUILDING_TITLE_SLOT_ID,
	BUILDING_TITLE_SLOT_KEY,
	buildingTitleText,
	isBuildingTitleItemType,
} from "./building-titles";
import {
	isTitleItemType,
	TITLE_SLOT_ID,
	TITLE_SLOT_KEY,
	titleColourCode,
} from "./player-titles";

describe("building titles (#1346)", () => {
	test("its own type and slot, apart from the title", () => {
		expect(isBuildingTitleItemType(BUILDING_TITLE_ITEM_TYPE)).toBe(true);
		expect(isBuildingTitleItemType("Limited Building Title")).toBe(true);
		expect(isBuildingTitleItemType("Player Title")).toBe(false);
		expect(isBuildingTitleItemType(null)).toBe(false);
		expect(isTitleItemType(BUILDING_TITLE_ITEM_TYPE)).toBe(false);
		expect(BUILDING_TITLE_SLOT_ID).not.toBe(TITLE_SLOT_ID);
		expect(BUILDING_TITLE_SLOT_KEY).not.toBe(TITLE_SLOT_KEY);
	});

	test("the words are the name after the prefix", () => {
		expect(buildingTitleText("Building Title: Do Not Touch")).toBe(
			"Do Not Touch"
		);
		expect(buildingTitleText(" Sentry Nest ")).toBe("Sentry Nest");
	});

	test("its colour is sent like a title's", () => {
		const item = { function: "ff4040", type: BUILDING_TITLE_ITEM_TYPE };
		expect(titleColourCode(item)).toBe("FF4040");
	});
});
