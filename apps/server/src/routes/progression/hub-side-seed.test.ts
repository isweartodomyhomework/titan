// The starting side contracts (job `seed-side-contracts`): written once,
// stocked at once, shown on the hub as side cards with no fees and a short
// clock, and taken by a player under the side contract cap.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { HubTakeResultSchema } from "@hype/contracts/contracts-hub";
import {
	ContractModel,
	ContractOfferModel,
	ContractTaskModel,
	GameContractMetaModel,
	GameContractRewardModel,
	LawModuleModel,
	LedgerEntryModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { player } from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { hubHarness } from "../../testing/hub-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { card, hubOf, send } = await hubHarness();
const { seedSideContractsJob } = await import("../../jobs/pkg-progression");
const { SIDE_CONTRACTS, SIDE_TIME_LIMIT_SECONDS } = await import(
	"../../services/game/challenges-contracts/side-contracts-data"
);
const { RANK_CONTRACTS } = await import(
	"../../services/game/challenges-contracts/rank-contracts-data"
);

setDefaultTimeout(60_000);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const ctx = () => ({
	alert: async () => {
		// Nothing to alert in this test.
	},
	log: () => {
		// Quiet.
	},
	name: "seed-side-contracts",
	signal: new AbortController().signal,
	startedAt: new Date(),
	trigger: "manual" as const,
});

const sideNeeds = async (skip?: string) => {
	await StoreItemModel.insertMany([
		{ legacyId: 2301, name: "Credits", quality: "Mythic", type: "Display" },
		{ legacyId: 2302, name: "XP", quality: "Mythic", type: "Display" },
	]);
	const codes = [
		...new Set(SIDE_CONTRACTS.flatMap((c) => c.tasks.map((t) => t.module))),
	].filter((code) => code !== skip);
	await LawModuleModel.insertMany(codes.map((code) => ({ code })));
};

describe("side contract seed data", () => {
	test("one contract per class, and the modes Titan runs", () => {
		const text = SIDE_CONTRACTS.flatMap((c) =>
			c.tasks.map((t) => `${t.parameters ?? ""} ${t.map ?? ""}`)
		).join(" ");
		for (const cls of [
			"scout",
			"soldier",
			"pyro",
			"demoman",
			"heavy",
			"engineer",
			"medic",
			"sniper",
			"spy",
		]) {
			expect(text, cls).toContain(`${cls}!SELF`);
		}
		expect(text).toContain("*orange*");
		expect(text).toContain("*mvm_*");
		expect(new Set(SIDE_CONTRACTS.map((c) => c.name)).size).toBe(
			SIDE_CONTRACTS.length
		);
	});

	test("every side contract pays less than the cheapest class contract", () => {
		const cheapest = RANK_CONTRACTS.reduce(
			(min, c) => Math.min(min, c.rewards.credits),
			Number.POSITIVE_INFINITY
		);
		const leastXp = RANK_CONTRACTS.reduce(
			(min, c) => Math.min(min, c.rewards.xp),
			Number.POSITIVE_INFINITY
		);
		for (const c of SIDE_CONTRACTS) {
			expect(c.rewards.credits, c.name).toBeLessThan(cheapest / 5);
			expect(c.rewards.xp, c.name).toBeLessThan(leastXp / 5);
		}
	});
});

describe("job seed-side-contracts", () => {
	test("waits for what the database lacks, then seeds and stocks side contracts once", async () => {
		const early = (await seedSideContractsJob.run(ctx())) as {
			created: string[];
			done: boolean;
		};
		expect(early.created).toEqual([]);
		expect(early.done).toBe(false);

		await sideNeeds();
		const first = (await seedSideContractsJob.run(ctx())) as {
			created: string[];
			done: boolean;
			stocked: number;
		};
		expect(first.created).toHaveLength(SIDE_CONTRACTS.length);
		expect(first.done).toBe(true);
		expect(first.stocked).toBeGreaterThanOrEqual(SIDE_CONTRACTS.length);

		const metas = await GameContractMetaModel.find({}).lean();
		expect(metas).toHaveLength(SIDE_CONTRACTS.length);
		expect(metas.every((m) => m.category === "side")).toBe(true);
		expect(
			metas.every((m) => m.timeLimitSeconds === SIDE_TIME_LIMIT_SECONDS)
		).toBe(true);

		const scrap = await ContractModel.findOne({ name: "Scrap Duty" }).lean();
		const robots = await ContractTaskModel.findOne({
			contractId: scrap?._id,
			description: "Destroy 60 robots in Mann vs. Machine",
		}).lean();
		expect(robots?.filter).toMatchObject({
			maps: { any: [{ match: "contains", pattern: "mvm_" }] },
			target: { kind: "robot" },
		});
		const rewards = await GameContractRewardModel.find({
			contractId: scrap?._id,
		}).lean();
		expect(rewards.map((r) => r.quantity).sort((a, b) => a - b)).toEqual([
			2, 600,
		]);

		const visitor = await hubOf(await send("GET", "/hub", null));
		const side = visitor.contracts.filter((c) => c.kind === "side");
		expect(side).toHaveLength(SIDE_CONTRACTS.length);
		for (const c of side) {
			expect(c.status).toBe("offered");
			expect(c.lateFeeCents).toBe(0);
			expect(c.timeLimitSeconds).toBe(SIDE_TIME_LIMIT_SECONDS);
		}

		const offers = await ContractOfferModel.countDocuments();
		const again = await seedSideContractsJob.run(ctx());
		expect(again).toEqual({ done: true, stocked: 0 });
		expect(await ContractOfferModel.countDocuments()).toBe(offers);
	});

	test("a contract missing a module is skipped whole, and the next run adds it", async () => {
		await sideNeeds("sap_building");
		const first = (await seedSideContractsJob.run(ctx())) as {
			created: string[];
			done: boolean;
		};
		expect(first.done).toBe(false);
		expect(first.created).not.toContain("Paperwork");
		expect(await ContractModel.exists({ name: "Paperwork" })).toBeNull();

		await LawModuleModel.create({ code: "sap_building" });
		const second = (await seedSideContractsJob.run(ctx())) as {
			created: string[];
			done: boolean;
		};
		expect(second).toMatchObject({ created: ["Paperwork"], done: true });
	});

	test("a player takes a seeded side contract: free, counted, on a short clock", async () => {
		await sideNeeds();
		await seedSideContractsJob.run(ctx());
		const me = await player(0);
		const board = await hubOf(await send("GET", "/hub", me.userId));
		const quick = board.contracts.find((c) => c.name === "Quick Feet");
		expect(quick?.status).toBe("offered");

		const res = await send(
			"POST",
			`/hub/contracts/${String(quick?.id)}/take`,
			me.userId
		);
		expect(res.status).toBe(200);
		const body = HubTakeResultSchema.parse(await res.json());
		expect(body.hub.side.today).toBe(1);
		const run = card(body.hub.contracts, body.runId);
		expect(run).toMatchObject({ kind: "side", status: "active" });
		const left = new Date(body.deadline).getTime() - Date.now();
		expect(left).toBeGreaterThan((SIDE_TIME_LIMIT_SECONDS - 60) * 1000);
		expect(left).toBeLessThanOrEqual(SIDE_TIME_LIMIT_SECONDS * 1000);
		expect(await LedgerEntryModel.countDocuments()).toBe(0);
	});
});
