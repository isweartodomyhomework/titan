// Server scope of grants and bans (`servers`): the pure rules, and which Ban
// rows the site and each game server count, against a real replica set.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import { createDb, mongoose } from "../index";
import { BanModel } from "../models/core";
import { testDatabaseUrl } from "../testing";
import { activeBanFilter, longestActiveBan } from "./bans";
import {
	isAllServers,
	normalizeServers,
	SCOPE_ENTRY_RE,
	scopeCovers,
} from "./server-scope";

const DATABASE_URL = testDatabaseUrl(
	"db_server_scope",
	process.env.DB_TEST_DATABASE_URL
);
const STEAM_ID = "76561198000000077";
const NOW = new Date("2026-12-14T12:00:00Z");
const PUB = { _id: "6b1f00000000000000000001", tags: ["pub"] };
const MVM = { _id: "6b1f00000000000000000002", tags: ["mvm"] };

describe("scope rules", () => {
	test("unset, empty or '*' means every server", () => {
		for (const s of [undefined, null, [], ["*"], [PUB._id, "*"]]) {
			expect(normalizeServers(s)).toEqual(["*"]);
			expect(isAllServers(s)).toBe(true);
		}
		expect(normalizeServers(["tag:mvm", PUB._id, "tag:mvm"])).toEqual([
			PUB._id,
			"tag:mvm",
		]);
		expect(isAllServers(["tag:mvm"])).toBe(false);
	});

	test("a server is covered by its id, one of its modes or '*'", () => {
		expect(scopeCovers(null, MVM)).toBe(true);
		expect(scopeCovers([PUB._id], PUB)).toBe(true);
		expect(scopeCovers([PUB._id], MVM)).toBe(false);
		expect(scopeCovers(["tag:mvm"], MVM)).toBe(true);
		expect(scopeCovers(["tag:mvm"], PUB)).toBe(false);
		expect(scopeCovers(["tag:mvm"], { _id: MVM._id })).toBe(false);
	});

	test("entries are '*', a 24-hex id or tag:<mode>", () => {
		for (const ok of ["*", PUB._id, "tag:mvm", "tag:jump_2"]) {
			expect(SCOPE_ENTRY_RE.test(ok)).toBe(true);
		}
		for (const bad of ["", "all", "tag:", "tag:MvM", "12", `${PUB._id}0`]) {
			expect(SCOPE_ENTRY_RE.test(bad)).toBe(false);
		}
	});
});

describe("which bans count", () => {
	beforeAll(async () => {
		await createDb({ DATABASE_URL, NODE_ENV: "test" });
	}, 60_000);
	beforeEach(async () => {
		await BanModel.deleteMany({});
	});
	afterAll(async () => {
		if (mongoose.connection.name.startsWith("hype_test")) {
			await mongoose.connection.dropDatabase();
		}
		await mongoose.disconnect();
	}, 60_000);

	const ban = (reason: string, servers?: string[]) =>
		BanModel.create({ permanent: true, reason, servers, steamId: STEAM_ID });
	const count = (scope: Parameters<typeof activeBanFilter>[2]) =>
		BanModel.countDocuments(activeBanFilter(STEAM_ID, NOW, scope));

	test("a scoped ban is game-only: the site ignores it, covered servers count it", async () => {
		await ban("MvM griefing", ["tag:mvm"]);
		expect(await count("site")).toBe(0);
		expect(await count(MVM)).toBe(1);
		expect(await count(PUB)).toBe(0);
		expect(await count("any")).toBe(1);
		expect(await longestActiveBan(STEAM_ID, NOW)).toBeNull();
		expect((await longestActiveBan(STEAM_ID, NOW, null, MVM))?.reason).toBe(
			"MvM griefing"
		);
	});

	test("an unscoped, empty or '*' ban counts everywhere", async () => {
		await ban("old row");
		await ban("empty", []);
		await ban("star", ["*"]);
		expect(await count("site")).toBe(3);
		expect(await count(PUB)).toBe(3);
		expect(await count(MVM)).toBe(3);
	});

	test("a ban for one server id counts there only", async () => {
		await ban("Pub only", [PUB._id]);
		expect(await count(PUB)).toBe(1);
		expect(await count(MVM)).toBe(0);
		expect(await count("site")).toBe(0);
	});
});
