// Team mission tallies (#41): the `mission:` counters of one batch reach the
// tally collection in one bulkWrite with upserts, and a later batch adds to
// the same rows.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_quests-law?replicaSet=rs0 \
//      bun test src/services/game/quests-law/missions-tally.test.ts
import { beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";

import { GameMissionTallyModel } from "@hype/db";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";

const A = "76561198000004321";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

describe("mission tallies", () => {
	test("mission: counters of one batch upsert every tally in one bulkWrite (#41)", async () => {
		const sim = await createSimServer(app);
		sim.connect(A);
		await sim.flush();
		const bulk = spyOn(GameMissionTallyModel, "bulkWrite");
		const single = spyOn(GameMissionTallyModel, "updateOne");
		sim.counter(A, "mission:m-6:red", 4);
		sim.counter(A, "mission:m-7:blue", 9);
		sim.flushCounters(A);
		await sim.flush();
		expect(bulk).toHaveBeenCalledTimes(1);
		expect(bulk.mock.calls[0]?.[0]).toHaveLength(2);
		expect(single).not.toHaveBeenCalled();
		bulk.mockRestore();
		single.mockRestore();
		sim.counter(A, "mission:m-6:red", 1);
		sim.flushCounters(A);
		await sim.flush();
		const rows = await GameMissionTallyModel.find(
			{ missionKey: { $in: ["m-6", "m-7"] }, steamId: A },
			{ missionKey: 1, points: 1, team: 1 }
		)
			.sort({ missionKey: 1 })
			.lean();
		expect(rows.map((r) => [r.missionKey, r.team, r.points])).toEqual([
			["m-6", "red", 5],
			["m-7", "blue", 9],
		]);
	});
});
