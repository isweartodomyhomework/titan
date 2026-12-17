// The bot API's world and holdings routes (/api/discord/bot/guild, /item,
// /events, /inventory, /wallet) through the real app and a test database.
import { beforeAll, describe, expect, test } from "bun:test";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import {
	type InventoryView,
	inventoryViewSchema,
	type WalletView,
	walletViewSchema,
} from "./holdings-schemas";
import { bootBotApi, ID, TOKEN_HASHES } from "./test-helpers";
import {
	type EventsView,
	eventsViewSchema,
	type GuildView,
	guildViewSchema,
	type ItemLookup,
	itemLookupSchema,
} from "./world-schemas";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.DISCORD_BOT_API_TOKEN_SHA256 = TOKEN_HASHES;
process.env.GUILDS_API_ENABLED = "true";

const { call, steamIds, userIds } = await bootBotApi();
const {
	EventModel,
	GuildMemberModel,
	GuildModel,
	InventoryItemModel,
	ProfileModel,
	StoreItemModel,
} = await import("@hype/db");

const HOUR = 3_600_000;

async function get<T>(path: string, discordId?: string) {
	const { body, status } = await call(path, { discordId });
	return { body: body as unknown as T, status };
}

let hatId = "";

beforeAll(async () => {
	const [hat, cap] = await StoreItemModel.create([
		{
			description: "A fixture hat",
			image: "images/items/fixture-hat.png",
			name: "Fixture Hat",
			price: 1500,
			quality: "Rare",
			type: "Hat",
		},
		{ name: "Fixture Hat Deluxe", price: 0, quality: "Common", type: "Hat" },
	]);
	hatId = String(hat?._id);
	await InventoryItemModel.create([
		{ itemId: hat?._id, quantity: 1, userId: userIds.Alpha },
		{ itemId: hat?._id, quantity: 1, userId: userIds.Alpha },
		{ itemId: cap?._id, quantity: 1, userId: userIds.Alpha },
	]);
	await ProfileModel.updateOne(
		{ userId: userIds.Alpha },
		{ $set: { credits: 12_345, gems: 7 } }
	);
	const guild = await GuildModel.create({
		color: "#3b82f6",
		description: "Fixture guild",
		emblem: "shield",
		memberCount: 2,
		name: "Fixture Guild",
		nameKey: "fixtureguild",
		ownerId: userIds.Alpha,
		score: 5000,
		tag: "FIX",
	});
	await GuildMemberModel.create([
		{
			guildId: guild._id,
			rank: "owner",
			steamId: steamIds.Alpha,
			userId: userIds.Alpha,
		},
		{ guildId: guild._id, steamId: steamIds.Bravo, userId: userIds.Bravo },
	]);
	const now = Date.now();
	await EventModel.create([
		{
			endAt: new Date(now + HOUR),
			startAt: new Date(now - HOUR),
			title: "Fixture live event",
		},
		{
			endAt: new Date(now + 26 * HOUR),
			startAt: new Date(now + 24 * HOUR),
			title: "Fixture next event",
		},
		{
			pending: true,
			startAt: new Date(now + 2 * HOUR),
			title: "Fixture pending event",
		},
		{
			endAt: new Date(now + 40 * 24 * HOUR),
			startAt: new Date(now + 30 * 24 * HOUR),
			title: "Fixture far event",
		},
	]);
});

describe("GET /guild", () => {
	test("a guild by tag in any case, its owner and top members", async () => {
		const { body, status } = await get<GuildView>("/guild?tag=fix");
		expect(status).toBe(200);
		expect(guildViewSchema.parse(body)).toEqual(body);
		expect(body).toMatchObject({
			guild: {
				memberCount: 2,
				name: "Fixture Guild",
				owner: "Alpha",
				score: 5000,
				tag: "FIX",
			},
			lastWeek: null,
			status: "ok",
		});
		if (body.status === "ok") {
			expect(body.top.map((m) => [m.name, m.rank])).toEqual([
				["Alpha", "owner"],
				["Bravo", "member"],
			]);
		}
	});

	test("an unknown or malformed tag", async () => {
		const answers = await Promise.all(
			["NOPE", "a", "!!!!"].map((tag) => get<GuildView>(`/guild?tag=${tag}`))
		);
		for (const { body } of answers) {
			expect(body).toEqual({ status: "not_found" });
		}
	});

	test("needs a tag", async () => {
		expect((await get("/guild")).status).toBe(400);
	});
});

describe("GET /item", () => {
	test("an exact name wins, the other matches are listed", async () => {
		const { body } = await get<ItemLookup>("/item?q=fixture%20hat");
		expect(itemLookupSchema.parse(body)).toEqual(body);
		expect(body).toMatchObject({
			also: ["Fixture Hat Deluxe"],
			item: {
				image: "/assets/images/items/fixture-hat.png",
				name: "Fixture Hat",
				quality: "Rare",
				shopPrice: 1500,
			},
			market: { listings: 0, lowestListing: null, volume7d: 0 },
			status: "ok",
		});
	});

	test("by id, and a name nothing matches", async () => {
		const byId = await get<ItemLookup>(`/item?q=${hatId}`);
		expect(byId.body).toMatchObject({
			also: [],
			item: { name: "Fixture Hat" },
		});
		const none = await get<ItemLookup>("/item?q=no%20such%20thing");
		expect(none.body).toEqual({ status: "not_found" });
	});
});

describe("GET /events", () => {
	test("live first, then the next ones; pending and far ones left out", async () => {
		const { body } = await get<EventsView>("/events");
		expect(eventsViewSchema.parse(body)).toEqual(body);
		expect(body.events.map((e) => [e.title, e.live])).toEqual([
			["Fixture live event", true],
			["Fixture next event", false],
		]);
	});
});

describe("GET /inventory and /wallet", () => {
	test("need the asker; not linked says so", async () => {
		expect((await get("/inventory")).status).toBe(400);
		expect((await get("/wallet")).status).toBe(400);
		expect((await get("/inventory", ID.nobody)).body).toEqual({
			status: "not_linked",
		});
		expect((await get("/wallet", ID.nobody)).body).toEqual({
			status: "not_linked",
		});
	});

	test("the asker's items: count, value and the most valuable first", async () => {
		const { body } = await get<InventoryView>("/inventory", ID.alpha);
		expect(inventoryViewSchema.parse(body)).toEqual(body);
		expect(body).toMatchObject({
			held: 0,
			status: "ok",
			steamId: steamIds.Alpha,
			total: 3,
		});
		if (body.status === "ok") {
			expect(body.valueCents).toBeGreaterThanOrEqual(0);
			expect(body.top.map((i) => [i.name, i.count])).toEqual([
				["Fixture Hat", 2],
				["Fixture Hat Deluxe", 1],
			]);
		}
	});

	test("the asker's balances", async () => {
		const { body } = await get<WalletView>("/wallet", ID.alpha);
		expect(walletViewSchema.parse(body)).toEqual(body);
		expect(body).toEqual({
			status: "ok",
			wallets: [
				{ balance: 12_345, change24h: 0, currency: "credits" },
				{ balance: 7, change24h: 0, currency: "gems" },
				{ balance: 0, change24h: 0, currency: "luckycoins" },
				{ balance: 0, change24h: 0, currency: "tokens" },
			],
		});
	});
});
