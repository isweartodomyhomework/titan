// The permanent rebirth boost (#675) is for career XP only, is applied once,
// and the level people see restarts while lifetime XP keeps counting.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	GamePlayerRevModel,
	GamePlayerStateModel,
	mongoose,
	ProfileModel,
	SeasonPlayerModel,
	XpEntryModel,
} from "@hype/db";

import type { App } from "../../../app";
import { grantProfileXp } from "../../core/grant-xp";
import { nextRebirth } from "../../rebirth/plan";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { A } from "./protocol.fixtures";
import { handleChange } from "./rev-changes";
import { runSiteAction } from "./site-ctx";

const SPENT = 2_525_000;

let app: App;
let userId: mongoose.Types.ObjectId;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

async function player(score: number, rebirths: number) {
	userId = new mongoose.Types.ObjectId();
	await ProfileModel.create({
		name: "rebirth-xp",
		...(rebirths > 0
			? { rebirth: { at: new Date(), count: rebirths, spentXp: SPENT } }
			: {}),
		score,
		steamId: A,
		userId,
	});
}

beforeEach(async () => {
	await clearGameDb();
});

const grant = (baseMilliXp: number) =>
	runSiteAction(
		{
			ledgerRef: { id: new mongoose.Types.ObjectId(), type: "Test" },
			type: "site.test",
			userId,
		},
		(ctx) =>
			ctx.rewards.grant(
				userId,
				[{ baseMilliXp, kind: "xp", reason: "other" }],
				{ reason: "test" }
			)
	);

const scoreOf = async () =>
	(await ProfileModel.findOne({ userId }).lean())?.score;
const seasonOf = async () =>
	(await SeasonPlayerModel.findOne({ userId }).lean())?.xp ?? 0;

describe("the reward kernel", () => {
	test("one rebirth: 1.5x career XP, 1x season XP, ledger row with the real amount", async () => {
		await player(SPENT, 1);
		const summary = await grant(1_000_000);
		expect(summary.xp).toBe(1500);
		expect(await scoreOf()).toBe(SPENT + 1500);
		expect(await seasonOf()).toBe(1000);
		const rows = await XpEntryModel.find({ userId }).lean();
		expect(rows.map((r) => [r.delta, r.balanceAfter])).toEqual([
			[1500, SPENT + 1500],
		]);
	});

	test("without a rebirth career and season XP stay equal", async () => {
		await player(0, 0);
		expect((await grant(1_000_500)).xp).toBe(1000);
		expect((await grant(500)).xp).toBe(1);
		expect(await scoreOf()).toBe(1001);
		expect(await seasonOf()).toBe(1001);
		const state = await GamePlayerStateModel.findOne({ steamId: A }).lean<{
			accrual: Record<string, number>;
		}>();
		expect(state?.accrual).toEqual({ xpMilli: 0 });
	});

	test("fractions are kept for career and season XP on their own", async () => {
		await player(SPENT, 1);
		expect((await grant(600)).xp).toBe(0);
		expect(await seasonOf()).toBe(0);
		// Career 900 + 900 = 1.8 XP, season 600 + 600 = 1.2 XP.
		expect((await grant(600)).xp).toBe(1);
		expect(await seasonOf()).toBe(1);
		// Career 800 + 150 = 0.95 XP, season 200 + 800 is never lost either.
		expect((await grant(100)).xp).toBe(0);
		expect((await grant(700)).xp).toBe(2);
		expect(await seasonOf()).toBe(2);
		expect(await scoreOf()).toBe(SPENT + 3);
	});

	test("level-ups count from the last rebirth, so the climb pays again", async () => {
		await player(SPENT, 1);
		const summary = await grant(2_000_000);
		expect(summary.levelUps).toEqual([2, 3]);
	});
});

test("arcade XP gets the same boost", async () => {
	await player(SPENT, 4);
	const session = await mongoose.startSession();
	try {
		const xp = await session.withTransaction(() =>
			grantProfileXp(userId, 15, { reason: "farm.harvest" }, session)
		);
		expect(xp).toBe(45);
	} finally {
		await session.endSession();
	}
	expect(await scoreOf()).toBe(SPENT + 45);
});

describe("the profile section game servers read", () => {
	const profileSection = async () => {
		const sim = await createSimServer(app);
		sim.connect(A, "Alice");
		await sim.flush();
		const sections = (await sim.snapshot(A)).body?.sections as
			| Record<string, Record<string, unknown>>
			| undefined;
		return sections?.profile;
	};

	test("no rebirth: count 0, boost 1, the shown level is the lifetime level", async () => {
		await player(45_000, 0);
		expect(await profileSection()).toMatchObject({
			level: 26,
			rebirth: {
				boost: 1,
				boostPct: 100,
				count: 0,
				lifetimeLevel: 26,
				nextLevel: 150,
				spentXp: 0,
			},
			score: 45_000,
		});
	});

	test("after a rebirth: shown level, lifetime score", async () => {
		await player(SPENT + 35_000, 2);
		expect(await profileSection()).toMatchObject({
			level: 25,
			levelProgress: 0.5,
			rebirth: {
				boost: 2,
				boostPct: 200,
				count: 2,
				lifetimeLevel: 151,
				nextLevel: nextRebirth(2).level,
				spentXp: SPENT,
			},
			score: SPENT + 35_000,
		});
	});

	test("a rebirth on the website makes the servers fetch the profile again", async () => {
		await handleChange({
			_id: {},
			clusterTime: { i: 1, t: 1_900_000_000 },
			fullDocument: { steamId: A },
			ns: { coll: "profiles" },
			operationType: "update",
			updateDescription: {
				updatedFields: { rebirth: { count: 1, spentXp: SPENT } },
			},
		});
		const row = await GamePlayerRevModel.findOne({ steamId: A }).lean<{
			revs?: Record<string, string>;
		}>();
		expect(row?.revs?.profile).toBe("1900000000000001");
	});
});
