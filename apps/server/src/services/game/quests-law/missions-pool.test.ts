// Team mission pool and the map's objective (#776): the game server sends what
// the map is played for, and a mission whose code can't happen there (the bomb
// on an Attack on Teufort payload map) is never in its pool.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_quests-law?replicaSet=rs0 \
//      bun test src/services/game/quests-law/missions-pool.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { GameMissionDefModel } from "@hype/db";
import { MissionPoolResponseSchema } from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { missionMatches } from "./catalog";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const coOp = (key: string, code: string) => ({
	code,
	gamemode: "Co-Op",
	key,
	name: key,
	points: 30,
});

describe("mission pool and the map's objective", () => {
	test("a payload map never gets bomb missions; an mvm_ map does", async () => {
		await GameMissionDefModel.create([
			coOp("robots", "kill"),
			coOp("bomb", "kill_bomb_carrier"),
			coOp("hatch", "kill_deliver_bomb"),
			coOp("reset", "reset_bomb"),
		]);
		const sim = await createSimServer(app);
		const keys = async (query: string) =>
			MissionPoolResponseSchema.parse(
				await (await sim.request("GET", `/missions/pool?${query}`)).json()
			)
				.items.map((i) => i.key)
				.sort();
		expect(
			await keys("categories=Co-Op&map=pl_upward&objective=payload")
		).toEqual(["robots"]);
		expect(await keys("categories=Co-Op&map=ctf_2fort&objective=flag")).toEqual(
			["bomb", "robots"]
		);
		expect(await keys("categories=Co-Op&map=mvm_decoy&objective=bomb")).toEqual(
			["bomb", "hatch", "reset", "robots"]
		);
		// An older plugin sends no objective: nothing is dropped.
		expect(await keys("categories=Co-Op&map=mvm_decoy")).toEqual([
			"bomb",
			"hatch",
			"reset",
			"robots",
		]);
		expect(
			(await sim.request("GET", "/missions/pool?objective=Bomb%3B")).status
		).toBe(400);
	});

	test("missionMatches checks the code against the objective", () => {
		const q = { categories: ["PvP"], gamemode: "", map: "pl_upward" };
		const def = { code: "escort_score", gamemode: "PvP", map: "" };
		expect(missionMatches(def, { ...q, objective: "payload" })).toBe(true);
		expect(missionMatches(def, { ...q, objective: "hill" })).toBe(false);
		expect(missionMatches({ ...def, code: "kill" }, q)).toBe(true);
	});
});
