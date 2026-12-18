// bun test apps/server/src/services/chat — runs against the local replica set.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	ChatMapChangeModel,
	ChatMessageModel,
	mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import type { ObjectId } from "./db";
import type { ChatActor } from "./emotes";
import { recordMapChange } from "./map-changes";
import { listMessages, openChannel } from "./messages";
import { registerChatServerDirectory } from "./servers";

const DB_URL = process.env.CHAT_TEST_DATABASE_URL ?? SERVER_TEST_DB_URL;
const channel = "5.6.7.8:27015";

async function makeUser(): Promise<ChatActor> {
	const steamId = "76561198000000901";
	const user = await UserModel.create({
		email: `${steamId}@steam.invalid`,
		name: "mapper",
		role: "user",
		steamId,
	});
	await ProfileModel.create({
		name: "Mapper",
		score: 0,
		steamId,
		userId: user._id as ObjectId,
	});
	return { plusUntil: null, role: "user", steamId, userId: String(user._id) };
}

beforeAll(async () => {
	await mongoose.connect(DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[ChatMapChangeModel, ChatMessageModel, ProfileModel, UserModel].map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
	registerChatServerDirectory({
		listServers: () =>
			Promise.resolve([
				{
					connecting: 0,
					countryId: "SG",
					flagId: "sg",
					hostname: "Titan.TF [SG] | Payload",
					ip: channel,
					map: "pl_upward",
					online: true,
					players: 0,
					regionId: "SEA",
					slots: 24,
				},
			]),
		playersIn: () => Promise.resolve([]),
		presenceEvents: () => Promise.resolve([]),
	});
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all([
		ChatMapChangeModel.deleteMany({}),
		ChatMessageModel.deleteMany({}),
		ProfileModel.deleteMany({}),
		UserModel.deleteMany({}),
	]);
});

describe("map change markers", () => {
	const t0 = Date.now() - 60 * 60_000;
	const at = (minute: number) => new Date(t0 + minute * 60_000);
	const start = (eventId: string, minute: number, map: string) =>
		recordMapChange({ at: at(minute), channel, eventId, map });

	test("stored once per event, in open, older pages and polls", async () => {
		const me = await makeUser();
		await start("e1", 0, "pl_upward");
		await start("e1", 0, "pl_upward"); // the same event sent again
		await start("e2", 1, "pl_upward"); // a reload of the running map
		const ids: string[] = [];
		for (const minute of [2, 10, 20]) {
			// biome-ignore lint/performance/noAwaitInLoops: ordered ids
			const row = await ChatMessageModel.create({
				channel,
				createdAt: at(minute),
				map: "pl_upward",
				message: `line ${minute}`,
				steamId: me.steamId,
			});
			ids.push(String(row._id));
		}
		await start("e3", 15, "koth_harvest_final");

		const opened = await openChannel(channel, me);
		expect(opened.maps?.map((m) => [m.map, m.mode])).toEqual([
			["pl_upward", "Payload"],
			["koth_harvest_final", "King of the Hill"],
		]);
		expect((await openChannel("global", me)).maps).toBeUndefined();

		// The page below the newest line holds the line at 10 and the start at 15.
		const older = await listMessages(channel, { before: ids[2], limit: 1 }, me);
		expect(older.items.map((m) => m.message)).toEqual(["line 10"]);
		expect(older.maps?.map((m) => m.map)).toEqual(["koth_harvest_final"]);

		const quiet = await listMessages(
			channel,
			{ after: ids[2], eventsAfter: at(16) },
			me
		);
		expect(quiet.maps).toEqual([]);
		await start("e4", 30, "cp_dustbowl");
		const polled = await listMessages(
			channel,
			{ after: ids[2], eventsAfter: at(16) },
			me
		);
		expect(polled.maps?.map((m) => m.map)).toEqual(["cp_dustbowl"]);
		expect(polled.cursor.eventsAfter).toEqual(at(30));
	});
});
