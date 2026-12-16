// players.look: the last look per player and class, for "Worn in game" on the
// profile.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { GamePlayerLookModel } from "@hype/db";

import type { App } from "../../../app";
import { createSimServer } from "../testing/sim";
import {
	A,
	allResultsOf,
	resetPlayersChat,
	resultOf,
	setupPlayersChat,
} from "./testing";

let app: App;

const HAT = { def: 378, model: "player/items/soldier/hat", quality: 6 };
const UNUSUAL = {
	def: 30_996,
	effect: 13,
	paint: 12_073_019,
	paint2: 5_801_378,
	quality: 5,
};

beforeAll(async () => {
	app = await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
});

const stored = async () =>
	await GamePlayerLookModel.findOne({ steamId: A }).lean<{
		hidden: boolean;
		looks: Record<string, { items: { def: number }[]; team: string }>;
	}>();

describe("players.look", () => {
	test("keeps the last look of each class; an older replay is ignored", async () => {
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		const now = sim.now();
		const look = { class: "soldier", items: [HAT, UNUSUAL], team: "red" };
		const first = sim.emit("players.look", A, look, { occurredAt: now });
		const flush = await sim.flush({ duplicate: true });
		const [r1, r2] = allResultsOf(sim, flush, first);
		expect(r1).toMatchObject({ result: { stored: true }, status: "applied" });
		expect(r2).toMatchObject({ original: "applied", status: "duplicate" });
		expect((await stored())?.looks.soldier).toMatchObject({
			items: [HAT, UNUSUAL],
			team: "red",
		});

		const older = sim.emit(
			"players.look",
			A,
			{ ...look, items: [HAT] },
			{ occurredAt: now - 5 }
		);
		const spy = sim.emit(
			"players.look",
			A,
			{ class: "spy", items: [HAT], team: "blu" },
			{ occurredAt: now - 5 }
		);
		const second = await sim.flush();
		expect(resultOf(sim, second, older)).toMatchObject({
			result: { stored: false },
		});
		expect(resultOf(sim, second, spy)).toMatchObject({
			result: { stored: true },
		});
		const doc = await stored();
		expect(doc?.looks.soldier?.items).toHaveLength(2);
		expect(doc?.looks.spy?.team).toBe("blu");
		expect(doc?.hidden).toBe(false);
	});

	test("a community server cannot say what a player wears", async () => {
		const sim = await createSimServer(app, { trust: "community" });
		sim.connect(A);
		const row = sim.emit("players.look", A, {
			class: "scout",
			items: [HAT],
			team: "red",
		});
		const flush = await sim.flush();
		expect(resultOf(sim, flush, row)).toMatchObject({
			result: { stored: false },
		});
		expect(await stored()).toBeNull();
	});

	test("an empty look and an unsafe model path are rejected", async () => {
		const sim = await createSimServer(app);
		sim.connect(A);
		const empty = sim.emit("players.look", A, {
			class: "scout",
			items: [],
			team: "red",
		});
		const unsafe = sim.emit("players.look", A, {
			class: "scout",
			items: [{ def: 1, model: "a b?c" }],
			team: "red",
		});
		const flush = await sim.flush();
		expect(resultOf(sim, flush, empty).status).toBe("rejected");
		expect(resultOf(sim, flush, unsafe).status).toBe("rejected");
	});
});
