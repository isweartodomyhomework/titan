// server-admin (#411): titan-mvm reports an MvM / Machine Attacks stall (no
// robot spawn in an active wave, or the wave stuck at 0 with players on) as
// `admin.log {kind: mvmStalled}`. The API keeps a server log row and opens the
// server's `mvmStalled` staff alert once per incident: more reports bump it,
// and one quiet for 30 min is closed by the next report, which opens a new one
// (and pages the staff Discord channel again).
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { GameAlertModel, ServerLogModel } from "@hype/db";

import type { App } from "../../../app";
import { skipDiscordLine } from "./log";
import {
	allResultsOf,
	MOD,
	PLAYER,
	resetServerAdmin,
	setupServerAdmin,
	staffed as staffedServer,
} from "./testing";

let app: App;

beforeAll(async () => {
	app = await setupServerAdmin();
}, 120_000);

beforeEach(async () => {
	await resetServerAdmin();
});

const OPEN = { kind: "mvmStalled" as const, resolvedAt: null };
const NO_SPAWN =
	"no robot spawned for 180 s in wave 3 of 7 on mvm_bigrock (mvm_bigrock_advanced1)";
const WAVE_ZERO =
	"wave stuck at 0 for 180 s with 4 human(s) on mvm_ma_tf_tower (no popfile)";

interface StallAlert {
	data?: { joins?: number; lastReason?: string };
	message?: string;
}

const stalled = (reason: string) => ({
	kind: "mvmStalled" as const,
	message: reason,
	name: "Defender",
});

describe("mvmStalled alert", () => {
	test("a stall report opens one alert with the reason and logs a row", async () => {
		const sim = await staffedServer(app, "Titan.TF | MvM");
		const row = sim.emit("admin.log", PLAYER, stalled(NO_SPAWN));
		const flush = await sim.flush({ duplicate: true });
		const [first, again] = allResultsOf(sim, flush, row);
		expect(first?.status).toBe("applied");
		expect(again?.status).toBe("duplicate");

		const alerts = await GameAlertModel.find({
			...OPEN,
			serverId: sim.serverId,
		}).lean<StallAlert[]>();
		expect(alerts).toHaveLength(1);
		expect(alerts[0]?.data?.joins).toBe(1);
		expect(alerts[0]?.data?.lastReason).toBe(NO_SPAWN);
		expect(alerts[0]?.message).toContain("MvM stalled");

		const logs = await ServerLogModel.find({ steamId: PLAYER }).lean();
		expect(logs).toHaveLength(1);
		expect(logs[0]?.message).toContain("MvM stalled");
		expect(logs[0]?.message).toContain("mvm_bigrock");
	});

	test("more reports of the same incident bump the open alert (one page)", async () => {
		const sim = await staffedServer(app, "Titan.TF | MvM");
		sim.emit("admin.log", PLAYER, stalled(NO_SPAWN));
		await sim.flush();
		sim.emit("admin.log", MOD, stalled(WAVE_ZERO));
		await sim.flush();
		const open = await GameAlertModel.find(OPEN).lean<StallAlert[]>();
		expect(open).toHaveLength(1);
		expect(open[0]?.data?.joins).toBe(2);
		expect(open[0]?.data?.lastReason).toBe(WAVE_ZERO);
	});

	test("an alert quiet for 30 min is closed by the next report, which opens a new one", async () => {
		const sim = await staffedServer(app, "Titan.TF | MvM");
		sim.emit("admin.log", PLAYER, stalled(NO_SPAWN));
		await sim.flush();
		// 2 h: past the MvM window (30 min), well inside the 24 h of the checks.
		await GameAlertModel.updateMany(OPEN, {
			$set: { "data.lastAt": new Date(Date.now() - 2 * 3_600_000) },
		});
		sim.emit("admin.log", PLAYER, stalled(WAVE_ZERO));
		await sim.flush();
		const open = await GameAlertModel.find(OPEN).lean<StallAlert[]>();
		expect(open).toHaveLength(1);
		expect(open[0]?.data?.joins).toBe(1);
		expect(open[0]?.data?.lastReason).toBe(WAVE_ZERO);
		expect(
			await GameAlertModel.countDocuments({
				kind: "mvmStalled",
				resolvedAt: { $ne: null },
			})
		).toBe(1);
	});

	test("a stall opens no ban or roles alert", async () => {
		const sim = await staffedServer(app, "Titan.TF | MvM");
		sim.emit("admin.log", PLAYER, stalled(NO_SPAWN));
		await sim.flush();
		expect(
			await GameAlertModel.countDocuments({
				kind: { $in: ["banCheckSkipped", "rolesCheckSkipped"] },
			})
		).toBe(0);
	});

	test("the staff Discord line names the server, then the map from the report", () => {
		expect(skipDiscordLine("mvmStalled", "Titan.TF | MvM", NO_SPAWN)).toBe(
			`Titan.TF | MvM: MvM stalled (${NO_SPAWN}). Players are waiting on robots that do not come: change the map or restart the server.`
		);
		expect(skipDiscordLine("mvmStalled", "Titan.TF | MvM", "")).toContain(
			"MvM stalled (unknown)"
		);
	});
});
