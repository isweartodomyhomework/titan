// The weapon breakdown of a legend's stats names the item definition index
// the plugin sent (#1118), from the TF2 item data, class by class; an index
// it does not know, or data that cannot be read, shows as "Weapon #<index>".
//
// Run: bun test src/services/legends/weapon-names.test.ts
import { describe, expect, test } from "bun:test";

import type { ClassItems } from "../tf2/catalog/class-items";
import { legendWeaponLabels } from "./weapon-names";

const items: ClassItems = {
	effectName: () => Promise.resolve(undefined),
	item: (tfClass, defindex) =>
		Promise.resolve(
			tfClass === "soldier" && defindex === 18
				? { name: "Rocket Launcher", slot: "primary" as const }
				: undefined
		),
};

describe("legendWeaponLabels", () => {
	test("names a known index, numbers an unknown one", async () => {
		const label = await legendWeaponLabels(["18", "99999", null], items);
		expect(label("18")).toBe("Rocket Launcher");
		expect(label("99999")).toBe("Weapon #99999");
	});

	test("a key that is not an index keeps its own label", async () => {
		const label = await legendWeaponLabels(["fists"], items);
		expect(label("fists")).toBe("fists");
	});

	test("item data that cannot be read numbers every index", async () => {
		const broken: ClassItems = {
			effectName: () => Promise.resolve(undefined),
			item: () => Promise.reject(new Error("item data is down")),
		};
		expect((await legendWeaponLabels(["18"], broken))("18")).toBe("Weapon #18");
		expect((await legendWeaponLabels(["18"], null))("18")).toBe("Weapon #18");
	});
});
