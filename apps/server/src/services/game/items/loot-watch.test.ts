// Loot watch (#850): a busy server that sends no loot opens one `lootSilent`
// alert, a quiet server never does, and the alert resolves when loot flows.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import type { mongoose } from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { GameAlertModel, GameEventModel, GameServerModel } = await import(
	"@hype/db"
);
await import("../../../services");
const { isLootSilent, LOOT_WATCH_MIN_BATCHES, watchLoot } = await import(
	"./loot-watch"
);

const NOW = new Date("2026-12-18T14:00:00Z");
const MINUTE = 60_000;
let seq = 0;

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

async function server(
	alias: string,
	apiKeyHash = `hash-${alias}`
): Promise<mongoose.Types.ObjectId> {
	const doc = await GameServerModel.create({
		address: `${alias}.test:27015`,
		alias,
		apiKeyHash,
	});
	return doc._id;
}

/** `n` events of `type`, `agoMin` minutes before NOW. */
async function events(
	serverId: mongoose.Types.ObjectId,
	type: string,
	n: number,
	agoMin = 30
) {
	const at = new Date(NOW.getTime() - agoMin * MINUTE);
	await GameEventModel.insertMany(
		Array.from({ length: n }, () => {
			seq += 1;
			return {
				class: "value",
				eventId: `install:${seq}`,
				expiresAt: new Date(NOW.getTime() + 86_400_000),
				installId: "install",
				occurredAt: at,
				payloadHash: `h${seq}`,
				receivedAt: at,
				seq,
				serverId,
				status: "applied",
				type,
			};
		})
	);
}

const open = (serverId: mongoose.Types.ObjectId) =>
	GameAlertModel.find({
		kind: "lootSilent",
		resolvedAt: null,
		serverId,
	}).lean();

describe("isLootSilent", () => {
	test("only enough play with no loot at all", () => {
		expect(isLootSilent(LOOT_WATCH_MIN_BATCHES, 0)).toBe(true);
		expect(isLootSilent(LOOT_WATCH_MIN_BATCHES - 1, 0)).toBe(false);
		expect(isLootSilent(LOOT_WATCH_MIN_BATCHES * 5, 1)).toBe(false);
	});
});

describe("watchLoot", () => {
	test("a busy server without loot opens one alert; loot resolves it", async () => {
		const busy = await server("busy");
		await events(busy, "counters.delta", LOOT_WATCH_MIN_BATCHES);

		const [row] = await watchLoot(NOW);
		expect(row).toMatchObject({ alias: "busy", loot: 0, silent: true });
		await watchLoot(NOW);
		expect(await open(busy)).toHaveLength(1);

		await events(busy, "economy.loot", 1, 5);
		const [after] = await watchLoot(NOW);
		expect(after).toMatchObject({ loot: 1, silent: false });
		expect(await open(busy)).toHaveLength(0);
		expect(
			await GameAlertModel.countDocuments({
				kind: "lootSilent",
				serverId: busy,
			})
		).toBe(1);
	});

	test("a quiet server, old rows and servers without a game key never alert", async () => {
		const quiet = await server("quiet");
		await events(quiet, "counters.delta", LOOT_WATCH_MIN_BATCHES - 1);
		const old = await server("old");
		await events(old, "counters.delta", LOOT_WATCH_MIN_BATCHES, 4 * 60);
		await server("listed-only", "");

		const rows = await watchLoot(NOW);
		expect(rows.map((r) => r.alias).sort()).toEqual(["old", "quiet"]);
		expect(rows.every((r) => !r.silent)).toBe(true);
		expect(await GameAlertModel.countDocuments({ kind: "lootSilent" })).toBe(0);
	});
});
