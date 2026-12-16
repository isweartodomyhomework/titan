import { describe, expect, test } from "bun:test";

import { packSection } from "./pack-sections";
import { canFetchPack, isPicturesPack, savedToNote } from "./pack-target";
import type { PackSummary } from "./types";

const remote = { key: "weare-titan" } as PackSummary;

describe("pack targets", () => {
	test("Pictures packs install without TF2", () => {
		const pictures = { remote, target: "pictures" } as const;
		expect(isPicturesPack(pictures)).toBe(true);
		expect(canFetchPack(pictures, false)).toBe(true);
		expect(canFetchPack({ ...pictures, remote: null }, true)).toBe(false);
	});

	test("TF2 packs need TF2", () => {
		expect(canFetchPack({ remote, target: "tf" }, false)).toBe(false);
		expect(canFetchPack({ remote, target: "tf" }, true)).toBe(true);
		// Packs from launchers' older data have no target: TF2.
		expect(canFetchPack({ remote }, false)).toBe(false);
	});

	test("Pictures packs have their own section", () => {
		expect(packSection("weare-titan", "pictures")).toBe("pictures");
		expect(packSection("weare-titan", "tf")).toBe("titan");
	});

	test("the card says where pictures go", () => {
		expect(savedToNote("C:\\Users\\a\\Pictures\\We Are Titan")).toBe(
			"Saved to C:\\Users\\a\\Pictures\\We Are Titan. Nothing goes into TF2."
		);
	});
});
