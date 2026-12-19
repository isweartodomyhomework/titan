// Tracking (pinning) a contract on the hub (#979). A taken side contract
// used to go to the quest pin, which only knows held quests, and failed with
// "Not one of your active quests". Contracts now pin their own run: only an
// open run (running, or finished and not claimed) of the signed-in player.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { ContractsHubSchema } from "@hype/contracts/contracts-hub";
import { ContractRunModel, mongoose } from "@hype/db";
import {
	player,
	runOf,
	seedContract,
} from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { hubHarness } from "../../testing/hub-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { card, codeOf, send } = await hubHarness();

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

const hubIn = async (res: Response) =>
	ContractsHubSchema.parse(((await res.json()) as { hub: unknown }).hub);

describe("track a contract", () => {
	test("a taken side contract can be tracked and untracked", async () => {
		const me = await player();
		const side = await seedContract("Quick Cap", { category: "side" });
		const runId = await runOf(me, side, "active", "side");

		// The old path: the quest pin does not know contract runs.
		const asQuest = await send("PUT", `/hub/quests/${runId}/pin`, me.userId, {
			pinned: true,
		});
		expect(asQuest.status).toBe(404);

		const on = await send("PUT", `/hub/contracts/${runId}/pin`, me.userId, {
			pinned: true,
		});
		expect(on.status).toBe(200);
		expect(card((await hubIn(on)).contracts, runId)).toMatchObject({
			kind: "side",
			pinned: true,
		});
		expect((await ContractRunModel.findById(runId).lean())?.pinned).toBe(true);

		const off = await send("PUT", `/hub/contracts/${runId}/pin`, me.userId, {
			pinned: false,
		});
		expect(off.status).toBe(200);
		expect(card((await hubIn(off)).contracts, runId)?.pinned).toBe(false);
	});

	test("a finished, unclaimed job can be tracked", async () => {
		const me = await player();
		const job = await seedContract("Street Sweeper", { category: "job" });
		const runId = await runOf(me, job, "complete");
		const res = await send("PUT", `/hub/contracts/${runId}/pin`, me.userId, {
			pinned: true,
		});
		expect(res.status).toBe(200);
		expect(card((await hubIn(res)).contracts, runId)?.pinned).toBe(true);
	});

	test("only the owner, and only an open run", async () => {
		const me = await player();
		const other = await player();
		const side = await seedContract("Quick Cap", { category: "side" });
		const runId = await runOf(me, side, "active", "side");

		const foreign = await send(
			"PUT",
			`/hub/contracts/${runId}/pin`,
			other.userId,
			{ pinned: true }
		);
		expect(foreign.status).toBe(404);
		expect(await codeOf(foreign)).toBe("NOT_FOUND");

		await ContractRunModel.updateOne(
			{ _id: runId },
			{ $set: { status: "abandoned" } }
		);
		const ended = await send("PUT", `/hub/contracts/${runId}/pin`, me.userId, {
			pinned: true,
		});
		expect(ended.status).toBe(404);
		expect((await ContractRunModel.findById(runId).lean())?.pinned).toBe(false);
	});
});
