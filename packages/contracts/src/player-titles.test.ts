import { describe, expect, test } from "bun:test";

import { ITEM_EFFECT_SLOTS, itemEffectOf } from "./item-effects";
import { itemTypeName } from "./item-type-names";
import {
	isTitleItemType,
	TITLE_ITEM_TYPE,
	TITLE_SLOT_ID,
	TITLE_SLOT_KEY,
	titleColourCode,
	titleText,
} from "./player-titles";

describe("player titles (#945)", () => {
	test("the slot id and key are not taken by a text item slot", () => {
		expect(ITEM_EFFECT_SLOTS.map((s) => s.slot)).not.toContain(TITLE_SLOT_ID);
		expect(ITEM_EFFECT_SLOTS.map((s) => s.key)).not.toContain(TITLE_SLOT_KEY);
	});

	test("the stored type is not a text item type, and players read Title", () => {
		expect(itemEffectOf(TITLE_ITEM_TYPE)).toBeNull();
		expect(itemTypeName(TITLE_ITEM_TYPE)).toBe("Title");
	});

	test("only the exact type is a title", () => {
		expect(isTitleItemType("Player Title")).toBe(true);
		expect(isTitleItemType(" Player Title ")).toBe(true);
		expect(isTitleItemType("Hud Title")).toBe(false);
		expect(isTitleItemType("Limited Hud Title")).toBe(false);
		expect(isTitleItemType(null)).toBe(false);
	});

	test("the text is the name without its prefix", () => {
		expect(titleText("Title: Admin")).toBe("Admin");
		expect(titleText("  Title:  Season Champion ")).toBe("Season Champion");
		expect(titleText("Moderator")).toBe("Moderator");
	});

	test("a title's own colour is sent with it, nothing else is (#517)", () => {
		const title = (fn: string | null) => ({
			function: fn,
			type: TITLE_ITEM_TYPE,
		});
		expect(titleColourCode(title("#ff4040"))).toBe("FF4040");
		expect(titleColourCode(title(" 3b9aab "))).toBe("3B9AAB");
		expect(titleColourCode(title(null))).toBeNull();
		expect(titleColourCode(title("red"))).toBeNull();
		const tag = { function: "#ff4040", type: "Name Tag" };
		expect(titleColourCode(tag)).toBeNull();
	});
});
