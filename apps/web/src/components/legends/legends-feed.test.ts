// The update page reads its latest notes from the Updates hub: a new entry
// shows without a change to the page, old ones and the page's own row stay
// out, and a failed read leaves the page with its own notes.
import { describe, expect, test } from "bun:test";
import type { UpdateCard } from "@hype/contracts/updates";

import { FEED_MAX, legendsFeedFrom, UPDATES_PATH } from "./legends-feed";

const card = (
	slug: string,
	date: string,
	patch: Partial<UpdateCard> = {}
): UpdateCard => ({
	cover: null,
	date,
	href: `/updates/${slug}`,
	id: slug,
	major: false,
	slug,
	source: { kind: "hype-patches" },
	summary: `Summary of ${slug}`,
	title: `Title of ${slug}`,
	type: "patch",
	...patch,
});

const page = (items: UpdateCard[]) => ({
	items,
	limit: 24,
	page: 1,
	pages: 1,
	total: items.length,
});

describe("legends feed", () => {
	test("reads the hub and keeps this season's entries, newest first", async () => {
		const asked: string[] = [];
		const feed = await legendsFeedFrom((path) => {
			asked.push(path);
			return Promise.resolve(
				page([
					card("advent", "2026-12-10T03:20:00.000Z", { type: "event" }),
					card("new-patch", "2026-12-20T09:00:00.000Z"),
					card("old-blog", "2024-06-29T00:00:00.000Z", { type: "blog" }),
				])
			);
		});
		expect(asked).toEqual([UPDATES_PATH]);
		expect(feed.map((f) => f.slug)).toEqual(["new-patch", "advent"]);
	});

	test("a new note shows without a change to the page", async () => {
		const before = await legendsFeedFrom(() =>
			Promise.resolve(page([card("advent", "2026-12-10T03:20:00.000Z")]))
		);
		const after = await legendsFeedFrom(() =>
			Promise.resolve(
				page([
					card("patch-2-2-1", "2026-12-21T12:00:00.000Z"),
					card("advent", "2026-12-10T03:20:00.000Z"),
				])
			)
		);
		expect(before.map((f) => f.title)).toEqual(["Title of advent"]);
		expect(after.map((f) => f.title)).toEqual([
			"Title of patch-2-2-1",
			"Title of advent",
		]);
	});

	test("leaves out the hub's row of this page itself", async () => {
		const feed = await legendsFeedFrom(() =>
			Promise.resolve(
				page([
					card("rotl", "2026-12-15T00:00:00.000Z", {
						href: "/return-of-the-legends",
					}),
				])
			)
		);
		expect(feed).toEqual([]);
	});

	test(`shows at most ${FEED_MAX}`, async () => {
		const items = Array.from({ length: FEED_MAX + 3 }, (_, i) =>
			card(`n${i}`, `2026-12-${String(10 + i).padStart(2, "0")}T00:00:00.000Z`)
		);
		const feed = await legendsFeedFrom(() => Promise.resolve(page(items)));
		expect(feed).toHaveLength(FEED_MAX);
		expect(feed[0]?.slug).toBe(`n${FEED_MAX + 2}`);
	});

	test("a failed or odd read leaves the feed empty", async () => {
		expect(
			await legendsFeedFrom(() => Promise.reject(new Error("down")))
		).toEqual([]);
		expect(await legendsFeedFrom(() => Promise.resolve({ nope: 1 }))).toEqual(
			[]
		);
	});
});
