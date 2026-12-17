import { describe, expect, test } from "bun:test";
import type { GalleryPage } from "@hype/contracts/gallery";

import { readWall, withNewPictures } from "./read-wall";

const page = (ids: string[], nextCursor: string | null): GalleryPage => ({
	from: "2017-01-01T00:00:00.000Z",
	images: ids.map((id) => ({
		color: "#000000",
		date: "2017-01-01T00:00:00.000Z",
		height: 1080,
		id,
		name: `${id}.jpg`,
		width: 1920,
	})),
	nextCursor,
	set: "weare",
	to: "2017-01-01T00:00:00.000Z",
	total: 3,
	years: { "2017": 3 },
});

describe("readWall", () => {
	test("follows the cursor to the last page and keeps the order", async () => {
		const asked: (string | null)[] = [];
		const set = await readWall("weare", (path, { cursor }) => {
			expect(path).toBe("/api/gallery/weare");
			asked.push(cursor);
			return Promise.resolve(
				cursor ? page(["c"], null) : page(["a", "b"], "next")
			);
		});
		expect(asked).toEqual([null, "next"]);
		expect(set.images.map((image) => image.id)).toEqual(["a", "b", "c"]);
		expect(set.total).toBe(3);
	});

	test("a failed page fails the read", () => {
		expect(
			readWall("weare", () => Promise.reject(new Error("offline")))
		).rejects.toThrow("offline");
	});
});

describe("withNewPictures", () => {
	const wall = { ...page(["b", "a"], null), id: "weare" as const, total: 2 };

	test("adds what the older read does not have, with the newer totals", () => {
		const set = withNewPictures(wall, page(["c", "b"], "next"));
		expect(set.images.map((image) => image.id)).toEqual(["c", "b", "a"]);
		expect(set.total).toBe(3);
	});

	test("nothing new leaves the wall as it is", () => {
		expect(withNewPictures(wall, page(["b"], null))).toBe(wall);
	});
});
