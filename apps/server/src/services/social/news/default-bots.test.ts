// The bots added from code: added once, the first check posts only the
// newest item, and one staff deleted stays deleted.
//   cd apps/server && bun test src/services/social/news/default-bots.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import http from "node:http";
import type { AddressInfo } from "node:net";

import {
	mongoose,
	NewsBotModel,
	NewsFeedModel,
	NewsSeenModel,
	PostModel,
} from "@hype/db";

import {
	resetTestDatabase,
	SERVER_TEST_DB_URL,
	SERVER_TEST_SCOPE,
	testDatabaseName,
} from "../../../testing/db";
import { deleteFeed } from "./admin-feeds";
import { DEFAULT_NEWS_BOTS, ensureDefaultBots } from "./default-bots";
import type { FetchDeps } from "./fetch";
import { runDueChecks } from "./run-checks";

const HOUR = 3_600_000;
const deps: FetchDeps = {
	checkUrl: () => undefined,
	isAllowedAddress: (ip) => ip === "127.0.0.1",
	resolve: async () => [{ address: "127.0.0.1", family: 4 }],
};
// Set again once the feed exists (see below), so the first check is due.
let t0 = new Date();
/** Stories in the source, the newest first; each an hour after the next. */
let stories = [5, 4, 3, 2, 1];
let server: http.Server;
let bots = DEFAULT_NEWS_BOTS;

const rss = () =>
	`<rss version="2.0"><channel><title>TF2 Official Blog</title><link>https://www.teamfortress.com</link>${stories
		.map(
			(n) =>
				`<item><title>Team Fortress 2 Update Released</title><link>https://www.teamfortress.com/post.php?id=${n}</link><guid>https://www.teamfortress.com/post.php?id=${n}</guid><pubDate>${new Date(t0.getTime() - (10 - n) * HOUR).toUTCString()}</pubDate><description>Update ${n}</description></item>`
		)
		.join("")}</channel></rss>`;

const links = async () =>
	(await PostModel.find({ kind: "news" }).sort({ createdAt: 1 }).lean()).map(
		(post) => (post.payload as { link: string }).link
	);
const story = (n: number) => `https://www.teamfortress.com/post.php?id=${n}`;

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	if (mongoose.connection.name !== testDatabaseName(SERVER_TEST_SCOPE)) {
		throw new Error(`Refusing to run against ${mongoose.connection.name}`);
	}
	await resetTestDatabase();
	await NewsBotModel.init();
	server = http.createServer((_req, res) => {
		res.writeHead(200, { "content-type": "application/rss+xml" });
		res.end(rss());
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as AddressInfo;
	bots = DEFAULT_NEWS_BOTS.map((bot) => ({
		...bot,
		url: `http://feeds.test:${port}/rss.xml`,
	}));
}, 60_000);

afterAll(async () => {
	server.closeAllConnections();
	server.close();
	await mongoose.disconnect();
});

describe("the bots added from code", () => {
	test("the TF2 blog is one of them, read from TF2's own site", () => {
		expect(DEFAULT_NEWS_BOTS.map((bot) => bot.url)).toEqual([
			"https://www.teamfortress.com/rss.xml",
		]);
	});

	test("are added once, also when two replicas start together", async () => {
		const runs = await Promise.all([
			ensureDefaultBots(bots),
			ensureDefaultBots(bots),
		]);
		expect(runs.flat()).toEqual(["TF2 Blog"]);
		expect(await ensureDefaultBots(bots)).toEqual([]);
		expect(await NewsBotModel.countDocuments()).toBe(1);
		expect(await NewsFeedModel.countDocuments()).toBe(1);
		// A new feed is due from the moment it is made. On a slow runner that
		// came more than a second after the module loaded, so the first check
		// (t0 + 1 s) found nothing due. Count the times from here instead.
		t0 = new Date();
	});

	test("the first check posts the newest item only", async () => {
		const now = new Date(t0.getTime() + 1000);
		expect(await runDueChecks({ deps, now })).toMatchObject({
			checked: 1,
			posted: 1,
		});
		expect(await links()).toEqual([story(5)]);
		// Every item is known by its id and its link.
		expect(await NewsSeenModel.countDocuments()).toBe(stories.length * 2);
	});

	test("later checks post what is new, once", async () => {
		stories = [6, ...stories];
		const at = (hours: number) => new Date(t0.getTime() + hours * HOUR);
		expect((await runDueChecks({ deps, now: at(1) })).posted).toBe(1);
		expect((await runDueChecks({ deps, now: at(2) })).posted).toBe(0);
		expect(await links()).toEqual([story(5), story(6)]);
	});

	test("one that staff deleted does not come back", async () => {
		const feed = await NewsFeedModel.findOne().lean();
		await deleteFeed(
			{
				id: new mongoose.Types.ObjectId(),
				name: "Staff One",
				steamId: "76561198000000001",
			},
			String(feed?._id),
			false
		);
		expect(await ensureDefaultBots(bots)).toEqual([]);
		expect(await NewsFeedModel.countDocuments()).toBe(0);
	});
});
