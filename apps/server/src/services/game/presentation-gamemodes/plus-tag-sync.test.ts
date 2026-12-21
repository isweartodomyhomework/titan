// One chat tag per player (#1166): `!tag` in game (`plus.set {field: "tag"}`)
// and the website's Custom Title (`PATCH /api/core/player-settings`) write the
// same `Profile.customTitle`, so each side reads the other's change: the game
// through the `plus` section, the website through the player settings.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_plus_tag?replicaSet=rs0 \
//      bun test src/services/game/presentation-gamemodes/plus-tag-sync.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import { ProfileModel } from "@hype/db";
import { type EventResult, PlusSectionSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	playerSettingsView,
	savePlayerSettings,
} from "../../core/player-settings";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { TAG_MAX } from "./plus";

const A = "76561198000004321";
const VIEWER = { plus: true, role: "user" };

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** A connected Titan+ player and their profile id. */
async function plusPlayer() {
	const sim = await createSimServer(app);
	sim.connect(A, "Tagger");
	await sim.heartbeat();
	await sim.drain();
	await ProfileModel.updateOne(
		{ steamId: A },
		{ $set: { plusUntil: new Date(Date.now() + 30 * 86_400_000) } }
	);
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	if (!profile) {
		throw new Error("no profile");
	}
	return { profileId: profile._id, sim };
}

/** `!tag <value>` in game, at `occurredAt` (seconds) when given. */
async function gameTag(sim: SimServer, value: string, occurredAt?: number) {
	const row = sim.emit("plus.set", A, { field: "tag", value }, { occurredAt });
	const res = await sim.flush();
	const r = res.results.get(sim.eventId(row.seq)) as EventResult | undefined;
	expect(r?.status).toBe("applied");
	return r?.result as { applied: string[]; ignored: string[] };
}

/** The tag the game reads. */
async function gameReads(sim: SimServer) {
	const snap = await sim.snapshot(A, { sections: ["plus"] });
	expect(snap.status).toBe(200);
	const sections = (snap.body?.sections ?? {}) as Record<string, unknown>;
	return PlusSectionSchema.parse(sections.plus).customTitle;
}

/** The tag the website's Titan+ settings show. */
async function siteReads() {
	const profile = await ProfileModel.findOne({ steamId: A }).lean();
	if (!profile) {
		throw new Error("no profile");
	}
	return playerSettingsView(profile, VIEWER).values.customTitle;
}

describe("one chat tag for the game and the website", () => {
	test("a website tag shows in game, and !tag afterwards changes it on both", async () => {
		const { profileId, sim } = await plusPlayer();
		await savePlayerSettings(
			profileId,
			{ customTitle: "Website" },
			new Date(Date.now() - 5000)
		);
		expect(await gameReads(sim)).toBe("Website");

		expect(await gameTag(sim, "Game")).toEqual({
			applied: ["customTitle"],
			ignored: [],
		});
		expect(await siteReads()).toBe("Game");
		expect(await gameReads(sim)).toBe("Game");

		await savePlayerSettings(profileId, { customTitle: "Website again" });
		expect(await gameReads(sim)).toBe("Website again");
		expect(await siteReads()).toBe("Website again");
	});

	test("!tag in the same second as a website save still wins", async () => {
		const { profileId, sim } = await plusPlayer();
		const second = sim.now();
		await savePlayerSettings(
			profileId,
			{ customTitle: "Website" },
			new Date(second * 1000 + 900)
		);
		expect(await gameTag(sim, "Game", second)).toEqual({
			applied: ["customTitle"],
			ignored: [],
		});
		expect(await siteReads()).toBe("Game");
		expect(await gameReads(sim)).toBe("Game");
	});

	test("a website save in a later second still beats an older game command", async () => {
		const { profileId, sim } = await plusPlayer();
		const second = sim.now();
		await savePlayerSettings(
			profileId,
			{ customTitle: "Website" },
			new Date((second + 1) * 1000)
		);
		expect(await gameTag(sim, "Game", second)).toEqual({
			applied: [],
			ignored: ["customTitle"],
		});
		expect(await siteReads()).toBe("Website");
	});

	test("a tag from the game is kept to the website's length", async () => {
		const { sim } = await plusPlayer();
		const long = "x".repeat(TAG_MAX + 10);
		await gameTag(sim, long);
		const stored = await ProfileModel.findOne({ steamId: A }).lean();
		expect(stored?.customTitle).toBe("x".repeat(TAG_MAX));
		expect(await siteReads()).toBe("x".repeat(TAG_MAX));
		expect(await gameReads(sim)).toBe("x".repeat(TAG_MAX));
	});
});
