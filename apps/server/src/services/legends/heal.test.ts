// Heals of Defeat the 7 Legends (#1002): regen over the time of a legend's
// turn (once), a missed order's heal (never above full), the second wind
// (once), the escort's share and kill, the counterattack line, and nothing
// on a beaten legend.
//
// Run: bun test src/services/legends/heal.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	legendCapHeal,
	legendCounterattackHeal,
	legendEscortSplit,
	legendHealConfig,
	legendRegenHeal,
	legendSecondWind,
	rotationTurnAt,
} from "@hype/contracts/legends-hunt";
import {
	LegendBossModel,
	LegendHealModel,
	LegendHuntModel,
	type mongoose,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../game/testing/setup";
import { ensureLegendOrders, settleLegendOrders } from "./fight";
import { legendEscortFold, requestLegendFold } from "./fold";
import { legendRegenWindow, runLegendHeals } from "./heal-tick";

setDefaultTimeout(30_000);

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MAX = 1_000_000;
type Id = mongoose.Types.ObjectId;

beforeAll(async () => {
	await setupGameTests([
		"LegendBoss",
		"LegendDelta",
		"LegendHeal",
		"LegendHunt",
		"LegendLedger",
		"LegendNews",
		"LegendOrder",
		"LegendOrderTick",
		"NewsBot",
		"Post",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** A hunt launched a day and an hour before `now`, the target of `now` awake. */
async function seed(
	now: number,
	extra: Record<string, unknown> = {}
): Promise<{ id: Id; slot: number }> {
	const hunt = await LegendHuntModel.create({
		endsAt: new Date(now + 10 * DAY),
		launchAt: new Date(now - DAY - HOUR),
		season: 1,
	});
	const slot = rotationTurnAt(new Date(now)).slot;
	const boss = await LegendBossModel.create({
		className: "medic",
		// Past the counterattack check, so it stays out of the other tests.
		counterDay: 100,
		hunt: hunt._id,
		maxHealth: MAX,
		name: `Legend ${slot}`,
		robotHealth: 20_000,
		season: 1,
		slot,
		steamId: `7656119800000010${slot}`,
		team: "blu",
		wakesAt: new Date(now - 2 * DAY),
		...extra,
	});
	return { id: boss._id, slot };
}

async function poolOf(bossId: Id): Promise<number> {
	await requestLegendFold(String(bossId));
	const boss = await LegendBossModel.findById(bossId, { damage: 1 }).lean();
	return boss?.damage ?? 0;
}

describe("heal math", () => {
	const config = legendHealConfig(1);

	test("regen grows with the time elapsed and slows in the last stand", () => {
		const hour = legendRegenHeal(config, MAX, "armour", HOUR, false);
		expect(hour).toBe(Math.floor(MAX * config.regen.perHour));
		expect(legendRegenHeal(config, MAX, "armour", 2 * HOUR, false)).toBe(
			2 * hour
		);
		expect(legendRegenHeal(config, MAX, "lastStand", HOUR, false)).toBe(
			Math.floor(hour * config.regen.phaseMultiplier.lastStand)
		);
		expect(legendRegenHeal(config, MAX, "armour", HOUR, true)).toBe(
			hour * config.sabotage.regenMultiplier
		);
		expect(legendRegenHeal(config, MAX, "armour", 0, false)).toBe(0);
	});

	test("a heal never lifts the bar above full, and a beaten legend never heals", () => {
		expect(legendCapHeal(10_000, 4000, MAX, false)).toBe(4000);
		expect(legendCapHeal(10_000, 50_000, MAX, false)).toBe(10_000);
		expect(legendCapHeal(10_000, 0, MAX, false)).toBe(0);
		expect(legendCapHeal(10_000, 50_000, MAX, true)).toBe(0);
		expect(legendCapHeal(10_000, MAX, MAX, false)).toBe(0);
	});

	test("the counterattack heals only after a day under its line", () => {
		const line = MAX * config.counterattack.minDamage;
		expect(legendCounterattackHeal(config, MAX, line - 1)).toBe(
			Math.round(MAX * config.counterattack.heal)
		);
		expect(legendCounterattackHeal(config, MAX, line)).toBe(0);
	});

	test("the second wind fires once below its line, unless its order was filled", () => {
		const low = MAX - MAX * (config.secondWind.below - 0.01);
		const wind = legendSecondWind(config, low, MAX, false, false);
		expect(wind.spent).toBe(true);
		expect(MAX - low + wind.heal).toBe(Math.round(MAX * config.secondWind.to));
		expect(legendSecondWind(config, low, MAX, true, false).heal).toBe(0);
		const stopped = legendSecondWind(config, low, MAX, false, true);
		expect(stopped).toEqual({ heal: 0, prevented: true, spent: true });
		expect(legendSecondWind(config, MAX / 2, MAX, false, false).spent).toBe(
			false
		);
	});

	test("the escort takes its share first and dies at zero", () => {
		expect(legendEscortSplit(1000, 10_000, 0.25)).toEqual({
			escort: 250,
			legend: 750,
		});
		expect(legendEscortSplit(1000, 100, 0.25)).toEqual({
			escort: 100,
			legend: 900,
		});
		expect(legendEscortSplit(1000, 0, 0.25)).toEqual({
			escort: 0,
			legend: 1000,
		});
		const rows = [{ delta: 1000 }, { delta: -500 }] as Parameters<
			typeof legendEscortFold
		>[2];
		expect(legendEscortFold(100, 0.25, rows)).toEqual({
			hpLeft: 0,
			taken: 100,
		});
	});

	test("the regen window waits for an hour, but not past the turn's end", () => {
		const start = Date.UTC(2027, 0, 1);
		const at = (ms: number) => new Date(start + ms);
		const turn = { endsAt: at(3 * HOUR), startsAt: at(0) };
		const boss = { regenAt: null, wakesAt: new Date(0) };
		const late = { regenAt: at(2.5 * HOUR), wakesAt: new Date(0) };
		const half = legendRegenWindow(boss, turn, at(HOUR / 2));
		const hour = legendRegenWindow(boss, turn, at(HOUR));
		const after = legendRegenWindow(late, turn, at(4 * HOUR));
		expect(half).toBeNull();
		expect(hour).toEqual({ from: at(0), to: at(HOUR) });
		expect(after).toEqual({ from: at(2.5 * HOUR), to: at(3 * HOUR) });
	});
});

describe("heals", () => {
	test("regen heals for the hours of the turn, once", async () => {
		const turn = rotationTurnAt(new Date());
		const when = new Date(turn.startsAt.getTime() + 2 * HOUR);
		const { id, slot } = await seed(when.getTime(), {
			damage: 500_000,
			regenAt: turn.startsAt,
		});
		const expected = legendRegenHeal(
			legendHealConfig(slot),
			MAX,
			"armour",
			2 * HOUR,
			false
		);
		expect(await runLegendHeals(when)).toEqual({ healed: expected });
		expect(await runLegendHeals(when)).toEqual({ healed: 0 });
		const heals = await LegendHealModel.find({ bossId: id }).lean();
		expect(heals.map((h) => [h.source, h.amount])).toEqual([
			["regen", expected],
		]);
		expect(await poolOf(id)).toBe(500_000 - expected);
	});

	test("a missed order heals, never above full", async () => {
		const now = Date.now();
		const { id } = await seed(now, { damage: 4000 });
		await ensureLegendOrders(new Date(now));
		const later = new Date(now + DAY);
		expect(await settleLegendOrders(later)).toEqual({ filled: 0, missed: 3 });
		const heals = await LegendHealModel.find({ bossId: id }).lean();
		expect(heals.map((h) => [h.source, h.amount])).toEqual([
			["missed_order", 4000],
		]);
		expect(await poolOf(id)).toBe(0);
	});

	test("the second wind heals once", async () => {
		const now = Date.now();
		const { id, slot } = await seed(now, {
			damage: 950_000,
			phase: "lastStand",
			regenAt: new Date(now),
		});
		await runLegendHeals(new Date(now));
		await runLegendHeals(new Date(now + 60_000));
		const heals = await LegendHealModel.find({
			bossId: id,
			source: "second_wind",
		}).lean();
		const to = legendHealConfig(slot).secondWind.to;
		expect(heals.map((h) => h.amount)).toEqual([MAX * to - 50_000]);
	});

	test("a beaten legend does not heal", async () => {
		const turn = rotationTurnAt(new Date());
		const when = new Date(turn.startsAt.getTime() + 2 * HOUR);
		const { id } = await seed(when.getTime(), {
			beatenAt: new Date(when.getTime() - HOUR),
			damage: MAX,
			regenAt: turn.startsAt,
		});
		expect(await runLegendHeals(when)).toEqual({ healed: 0 });
		expect(await LegendHealModel.countDocuments({ bossId: id })).toBe(0);
	});
});
