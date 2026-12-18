// Dead-letter queue of the delayed job queue against the local replica set:
// a failed run is moved, never dropped, and moves and requeues apply once.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { DeadJobModel, DelayedJobModel, mongoose } = await import("@hype/db");
await import("../../services");
const store = await import("./store");

beforeAll(async () => {
	await resetTestDatabase();
	await DelayedJobModel.init();
	await DeadJobModel.init();
}, 60_000);

beforeEach(async () => {
	await DelayedJobModel.deleteMany({});
	await DeadJobModel.deleteMany({});
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const past = (ms = 1000) => new Date(Date.now() - ms);

describe("dead letters", () => {
	test("dead letters are kept once and requeue exactly once", async () => {
		await store.scheduleJobs([{ key: "d", name: "dead", runAt: past() }]);
		const rows = await store.claimDue("dead", "tok", new Date(), 60_000);
		expect(rows).toHaveLength(1);
		const ids = rows.map((r) => r._id);
		// A double settle (or two racing ones) moves the row once.
		const moved = await Promise.all([
			store.deadLetterClaim("tok", ids, "boom"),
			store.deadLetterClaim("tok", ids, "boom"),
		]);
		expect(moved.reduce((a, b) => a + b, 0)).toBe(1);
		expect(await DelayedJobModel.countDocuments({})).toBe(0);
		expect(await DeadJobModel.countDocuments({ name: "dead" })).toBe(1);

		// Ten parallel requeues put it back once, due now, fresh attempts.
		const requeued = await Promise.all(
			Array.from({ length: 10 }, () => store.requeueDead("dead"))
		);
		expect(requeued.reduce((a, b) => a + b, 0)).toBe(1);
		expect(await DeadJobModel.countDocuments({})).toBe(0);
		const back = await DelayedJobModel.find({ name: "dead" }).lean();
		expect(back).toHaveLength(1);
		expect(back[0]?.attempts).toBe(0);
		expect(back[0]?.runAt.getTime()).toBeLessThanOrEqual(Date.now());

		// Dying again counts a second death on the same dead letter.
		const again = await store.claimDue("dead", "tok2", new Date(), 60_000);
		await store.deadLetterClaim(
			"tok2",
			again.map((r) => r._id),
			"boom 2"
		);
		await store.scheduleJobs([{ key: "d", name: "dead", runAt: past() }]);
		const third = await store.claimDue("dead", "tok3", new Date(), 60_000);
		await store.deadLetterClaim(
			"tok3",
			third.map((r) => r._id),
			"boom 3"
		);
		const dead = await DeadJobModel.find({ name: "dead" }).lean();
		expect(dead).toHaveLength(1);
		expect(dead[0]?.deaths).toBe(2);
		expect(dead[0]?.lastError).toBe("boom 3");
	});
});
