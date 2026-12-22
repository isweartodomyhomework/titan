// The item picture of an accepted Workshop item is generated, never the
// Workshop thumbnail (#1364).
import { describe, expect, test } from "bun:test";

import { DRAWN_ITEM_IMAGES, workshopItemImage } from "./workshop-item-image";

describe("workshopItemImage", () => {
	test("a name tag gets the drawn name tag, whatever picture it was sent with", () => {
		expect(
			workshopItemImage("Name Tag", "https://example.com/thumb.webp")
		).toEqual({
			how: "drawn",
			image: "images/items/name_tag.png",
			problem: null,
		});
	});

	test("calls, cries, dyes and songs get the shared picture of their type", () => {
		for (const [type, image] of Object.entries(DRAWN_ITEM_IMAGES)) {
			expect(workshopItemImage(type, "https://example.com/a.jpg").image).toBe(
				image
			);
		}
		expect(workshopItemImage(" Medic Cry ", "").image).toBe(
			"images/items/medic_call.png"
		);
	});

	test("a text item has no picture: the site draws its text", () => {
		expect(workshopItemImage("Hud Title", "https://example.com/a.png")).toEqual(
			{ how: "text", image: "", problem: null }
		);
		expect(workshopItemImage("Chat Bubble", null).how).toBe("text");
	});

	test("other kinds use the submission's own item picture", () => {
		expect(workshopItemImage("Emote", " https://example.com/e.png ")).toEqual({
			how: "own",
			image: "https://example.com/e.png",
			problem: null,
		});
	});

	test("another kind with no item picture of its own is a failure, not a fallback", () => {
		const result = workshopItemImage("Weapon", "  ");
		expect(result.image).toBeNull();
		expect(result.problem).toContain("needs its own item picture");
	});
});
