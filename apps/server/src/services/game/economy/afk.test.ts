// AFK XP rules (#799, `AFK_RULES` in @hype/game-contract):
// - a kill or assist on an AFK human gives 0 XP (`xp:<reason>:afkVictim`);
// - an AFK player earns in full: award XP (`xp:<reason>:afk` from older plugin
//   builds keeps 100 %), and the `playtime:afk` seconds earn gems, lucky coins
//   and "Time Played" XP like any other second.
// The plugin only reports the idle detector's state; the server applies the
// rules. Pure rules first, then the counters through the batch endpoint.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { GamePlayerStateModel, GameServerModel, ProfileModel } from "@hype/db";
import { AFK_RULES, type EventResult, xpKeepPct } from "@hype/game-contract";

import type { App } from "../../../app";
import { type GameServerDoc, toServerCtx } from "../core/trust";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	clearBoostCache,
	gemsPerDrop,
	luckyPerCoin,
	serverBoostState,
	TIME_RATES,
	xpBonusPct,
} from "./boosts";
import { localTime } from "./clock";
import { capSeconds } from "./playtime";
import { keptMilliXp } from "./progress";

const A = "76561198000004321";

/* ------------------------------- pure rules ------------------------------- */

describe("AFK rules (pure)", () => {
	test("only an AFK victim gives 0; an AFK earner keeps 100 %; AFK = 60 s idle", () => {
		expect(AFK_RULES).toEqual({ idleSeconds: 60, victimKeepPct: 0 });
		expect(xpKeepPct(undefined)).toBe(100);
		expect(xpKeepPct("afk")).toBe(100);
		expect(xpKeepPct("afkVictim")).toBe(0);
	});

	test("kept milli-XP rounds down and is never negative", () => {
		expect(keptMilliXp(30_000, undefined)).toBe(30_000);
		expect(keptMilliXp(30_000, "afk")).toBe(30_000);
		expect(keptMilliXp(325, "afk")).toBe(325);
		expect(keptMilliXp(30_000, "afkVictim")).toBe(0);
		expect(keptMilliXp(-5000, "afk")).toBe(0);
	});

	test("a seconds budget caps the seconds and is never negative", () => {
		expect(capSeconds(150, 1000)).toBe(150);
		expect(capSeconds(150, 120)).toBe(120);
		expect(capSeconds(150, 119.9)).toBe(119);
		expect(capSeconds(150, -5)).toBe(0);
	});
});

/* ------------------------------ through the API ------------------------------ */

let app: App;

beforeAll(async () => {
	app = await setupGameTests([], { rewardPlugins: true });
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	clearBoostCache();
});

const profileOf = (steamId: string) => ProfileModel.findOne({ steamId }).lean();

async function accrualOf(steamId: string) {
	return (
		await GamePlayerStateModel.findOne({ steamId }).lean<{
			accrual: Record<string, number>;
		}>()
	)?.accrual;
}

async function serverCtx(sim: SimServer) {
	const doc = await GameServerModel.findById(sim.serverId).lean();
	return toServerCtx(doc as unknown as GameServerDoc);
}

/** XP bonus (×100) the server applies to `steamId` at `at` (no session time). */
async function bonusPct(sim: SimServer, steamId: string, at: Date) {
	clearBoostCache();
	const server = await serverCtx(sim);
	const state = await serverBoostState(server, at);
	clearBoostCache();
	const p = await profileOf(steamId);
	return xpBonusPct({
		local: localTime(at, server.region),
		name: p?.name ?? "",
		sessionSeconds: 0,
		state,
		userId: String(p?.userId),
	});
}

const boostedMilli = (milli: number, pct: number) =>
	Math.floor((milli * (100 + pct)) / 100 / 1000);

async function joined(sim: SimServer, steamId: string) {
	sim.connect(steamId);
	await sim.flush();
}

/** Flush the queued counters of `steamId`; the result of that event and its time. */
async function flushOne(sim: SimServer, steamId: string) {
	sim.flushCounters(steamId);
	const row = sim.outbox.at(-1);
	const { results } = await sim.flush();
	await sim.drain();
	return {
		at: new Date((row?.occurredAt ?? 0) * 1000),
		result: results.get(sim.eventId(row?.seq ?? 0)) as EventResult | undefined,
	};
}

describe("kills and assists on an AFK human", () => {
	test("give 0 XP but the event is applied (not an unknown key)", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		sim.counter(A, "xp:kill:afkVictim", 30_000);
		sim.counter(A, "xp:assist:afkVictim", 15_000);
		const { result } = await flushOne(sim, A);
		expect(result?.status).toBe("applied");
		expect(
			(result?.result as { ignored: string[] } | undefined)?.ignored ?? []
		).toEqual([]);
		expect((await profileOf(A))?.score ?? 0).toBe(0);
	});

	test("an AFK victim's kill does not pay out next to a normal kill", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		sim.counter(A, "xp:kill", 30_000);
		sim.counter(A, "xp:kill:afkVictim", 30_000 * 5);
		const { at } = await flushOne(sim, A);
		const pct = await bonusPct(sim, A, at);
		expect((await profileOf(A))?.score).toBe(boostedMilli(30_000, pct));
	});

	test("forged modifiers grant nothing: stacked, wrong case or unknown", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		sim.counter(A, "xp:kill:afkVictim:afk", 30_000);
		sim.counter(A, "xp:kill:afk:afkVictim", 30_000);
		sim.counter(A, "xp:kill:AFKVICTIM", 30_000);
		sim.counter(A, "xp:kill:victim", 30_000);
		const { result } = await flushOne(sim, A);
		expect(result?.status).toBe("applied");
		expect(
			(result?.result as { ignored: string[] } | undefined)?.ignored
		).toEqual(
			expect.arrayContaining([
				"xp:kill:AFKVICTIM",
				"xp:kill:afk:afkVictim",
				"xp:kill:afkVictim:afk",
				"xp:kill:victim",
			])
		);
		expect((await profileOf(A))?.score ?? 0).toBe(0);
	});
});

describe("XP of an AFK player", () => {
	test("awards keep 100 %; unknown reasons and modifiers are ignored", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		sim.counter(A, "xp:kill:afk", 30_000);
		sim.counter(A, "xp:nope", 5000);
		sim.counter(A, "xp:kill:bogus", 30_000);
		const { at, result } = await flushOne(sim, A);
		expect(result?.status).toBe("applied");
		expect(
			(result?.result as { ignored: string[] } | undefined)?.ignored
		).toEqual(expect.arrayContaining(["xp:nope", "xp:kill:bogus"]));
		const pct = await bonusPct(sim, A, at);
		expect((await profileOf(A))?.score).toBe(boostedMilli(30_000, pct));
	});

	test("AFK seconds earn gems, lucky coins and Time Played XP like active seconds", async () => {
		const sim = await createSimServer(app);
		const now = sim.now();
		sim.connect(A, "Player", now - 560);
		await sim.flush();
		// 540 s connected, 300 of them AFK: all 540 seconds count.
		sim.counter(A, "playtime:red", 540);
		sim.counter(A, "playtime:afk", 300);
		sim.flushCounters(A, { from: now - 540, to: now });
		const row = sim.outbox.at(-1);
		await sim.flush();
		await sim.drain();
		const at = new Date((row?.occurredAt ?? 0) * 1000);
		const acc = await accrualOf(A);
		// 540 s: 3 gem drops, 9 coins, 1 time XP drop (240 s carried).
		expect(acc).toMatchObject({
			econSeconds: 540,
			gemSec: 0,
			luckySec: 0,
			xpSec: 240,
		});
		expect(acc?.afkXpSec).toBeUndefined();
		const server = await serverCtx(sim);
		clearBoostCache();
		const state = await serverBoostState(server, at);
		const local = localTime(at, server.region);
		const p = await profileOf(A);
		expect(p?.gems).toBe(
			3 * gemsPerDrop({ local, name: "Player", plus: false, state })
		);
		expect(p?.luckycoins).toBe(9 * luckyPerCoin(local));
		const pct = await bonusPct(sim, A, at);
		expect(p?.score).toBe(boostedMilli(TIME_RATES.timeXpBase * 1000, pct));
	});

	test("the leftover of the old AFK share folds into the time XP once", async () => {
		const sim = await createSimServer(app);
		const now = sim.now();
		sim.connect(A, "Player", now - 560);
		await sim.flush();
		await GamePlayerStateModel.updateOne(
			{ steamId: A },
			{ $set: { "accrual.afkXpSec": 250 } },
			{ upsert: true }
		);
		sim.counter(A, "playtime:red", 60);
		sim.flushCounters(A, { from: now - 60, to: now });
		const row = sim.outbox.at(-1);
		await sim.flush();
		await sim.drain();
		const acc = await accrualOf(A);
		expect(acc?.afkXpSec).toBeUndefined();
		expect(acc?.xpSec).toBe(10);
		const pct = await bonusPct(sim, A, new Date((row?.occurredAt ?? 0) * 1000));
		expect((await profileOf(A))?.score).toBe(
			boostedMilli(TIME_RATES.timeXpBase * 1000, pct)
		);
	});

	test("forged AFK seconds above the team seconds earn nothing extra", async () => {
		const sim = await createSimServer(app);
		const now = sim.now();
		sim.connect(A, "Player", now - 560);
		await sim.flush();
		sim.counter(A, "playtime:red", 100);
		sim.counter(A, "playtime:afk", 50_000);
		sim.flushCounters(A, { from: now - 540, to: now });
		await sim.flush();
		// AFK seconds are a subset of the team seconds (players-chat clamps them).
		expect(await accrualOf(A)).toMatchObject({
			econSeconds: 100,
			xpSec: 100,
		});
		expect((await profileOf(A))?.score ?? 0).toBe(0);
	});

	test("dev servers grant no time XP, AFK or not", async () => {
		const sim = await createSimServer(app, { devSteamIds: [A], trust: "dev" });
		const now = sim.now();
		sim.connect(A, "Player", now - 560);
		await sim.flush();
		sim.counter(A, "playtime:red", 540);
		sim.counter(A, "playtime:afk", 540);
		sim.flushCounters(A, { from: now - 540, to: now });
		await sim.flush();
		expect((await profileOf(A))?.score ?? 0).toBe(0);
	});
});
