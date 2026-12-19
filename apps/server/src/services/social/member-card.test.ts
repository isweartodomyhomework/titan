// Titan 3 numbers (#967): the backfill numbers players in order of first
// sign-in (createdAt, then _id), skips rows that are not a player's sign-in,
// never changes or reuses a number, and new sign-ins get the next one.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/social/member-card.test.ts
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import { memberFinish, padMemberNumber } from "@hype/contracts/member-card";
import {
	MEMBER_COUNTER_ID,
	MemberNumberCounterModel,
	mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";
import {
	assignMemberNumber,
	HOOK_GRACE_MS,
	MEMBER_NUMBERS_MIGRATION_ID,
	numberMembers,
} from "@hype/db/lib/member-numbers";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
	SERVER_TEST_SCOPE,
	testDatabaseName,
} from "../../testing/db";
import { memberCardOf } from "./member-card";

const markers = () => mongoose.connection.collection("data_migrations");
const T0 = new Date("2026-01-01T00:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
let nextSteam = 76_561_198_000_000_001n;

/** A user row as Better Auth's Steam sign-in writes it. */
async function signIn(createdAt: Date, extra: Record<string, unknown> = {}) {
	const steamId = String(nextSteam);
	nextSteam += 1n;
	const user = await UserModel.collection.insertOne({
		createdAt,
		email: `${steamId}@steam.invalid`,
		emailVerified: false,
		name: `Player ${steamId.slice(-3)}`,
		role: "user",
		steamId,
		updatedAt: createdAt,
		...extra,
	});
	return { _id: user.insertedId, steamId };
}

async function numberOf(id: mongoose.Types.ObjectId) {
	const row = await UserModel.findById(id).select({ memberNumber: 1 }).lean();
	return row?.memberNumber ?? null;
}

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	if (mongoose.connection.name !== testDatabaseName(SERVER_TEST_SCOPE)) {
		throw new Error(`Refusing to run against ${mongoose.connection.name}`);
	}
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

beforeEach(async () => {
	await Promise.all([
		UserModel.deleteMany({}),
		ProfileModel.deleteMany({}),
		MemberNumberCounterModel.deleteMany({}),
		markers().deleteMany({}),
	]);
});

describe("member numbers", () => {
	test("backfill numbers by createdAt then _id, skips non-players, once", async () => {
		const third = await signIn(at(5));
		const first = await signIn(at(1));
		const demo = await signIn(at(2), { image: "/demo/avatars/01.svg" });
		const noSteam = await signIn(at(3), { steamId: null });
		const second = await signIn(at(4));
		// A tie on createdAt: the lower _id first.
		const tieA = await signIn(at(9));
		const tieB = await signIn(at(9));

		const run = await numberMembers({ now: at(60) });
		expect(run).toMatchObject({
			numbered: 5,
			ready: true,
			skipped: 2,
			total: 5,
		});
		expect(await numberOf(first._id)).toBe(1);
		expect(await numberOf(second._id)).toBe(2);
		expect(await numberOf(third._id)).toBe(3);
		expect(await numberOf(tieA._id)).toBe(4);
		expect(await numberOf(tieB._id)).toBe(5);
		expect(await numberOf(demo._id)).toBeNull();
		expect(await numberOf(noSteam._id)).toBeNull();
		expect(
			await markers().findOne({ _id: MEMBER_NUMBERS_MIGRATION_ID as never })
		).toMatchObject({ changed: 5 });

		// Idempotent: a second run changes nothing.
		const again = await numberMembers({ now: at(70) });
		expect(again).toMatchObject({ numbered: 0, ready: true, total: 5 });
		expect(await numberOf(first._id)).toBe(1);
	});

	test("a sign-in waits for the backfill, then takes the next number", async () => {
		const old = await signIn(at(1));
		const early = await signIn(at(2));
		// The counter is not ready yet: the hook leaves the row to the backfill.
		expect(await assignMemberNumber(early._id)).toBeNull();
		await numberMembers({ now: at(10) });
		expect(await numberOf(old._id)).toBe(1);
		expect(await numberOf(early._id)).toBe(2);

		const fresh = await signIn(new Date());
		expect(await assignMemberNumber(fresh._id)).toBe(3);
		// Asking again never changes it.
		expect(await assignMemberNumber(fresh._id)).toBe(3);
		const demo = await signIn(new Date(), { image: "/demo/avatars/02.svg" });
		expect(await assignMemberNumber(demo._id)).toBeNull();
	});

	test("numbers are never reused and the sweep picks up missed rows", async () => {
		const a = await signIn(at(1));
		const b = await signIn(at(2));
		await numberMembers({ now: at(10) });
		await UserModel.deleteOne({ _id: b._id });
		const c = await signIn(new Date());
		expect(await assignMemberNumber(c._id)).toBe(3);

		// A row the hook missed: numbered once it is older than the grace.
		const missed = await signIn(new Date(Date.now() - HOOK_GRACE_MS - 60_000));
		const sweep = await numberMembers({ now: new Date() });
		expect(sweep.numbered).toBe(1);
		expect(await numberOf(missed._id)).toBe(4);
		expect(await numberOf(a._id)).toBe(1);
		const counter =
			await MemberNumberCounterModel.findById(MEMBER_COUNTER_ID).lean();
		expect(counter).toMatchObject({ ready: true, seq: 4 });
	});

	test("an aborted backfill is not ready; the next run carries on in order", async () => {
		const a = await signIn(at(1));
		const b = await signIn(at(2));
		const aborted = new AbortController();
		aborted.abort();
		const run = await numberMembers({ now: at(10), signal: aborted.signal });
		expect(run).toMatchObject({ numbered: 0, ready: false });
		expect(await assignMemberNumber(b._id)).toBeNull();
		await numberMembers({ now: at(10) });
		expect(await numberOf(a._id)).toBe(1);
		expect(await numberOf(b._id)).toBe(2);
	});
});

describe("member card", () => {
	test("number, finish, plain name and role; private hides the date", async () => {
		const user = await signIn(at(1));
		await ProfileModel.collection.insertOne({
			name: "<#ff0000>Scout",
			steamId: user.steamId,
			userId: user._id,
		});
		expect((await memberCardOf(user.steamId)).number).toBeNull();
		await numberMembers({ now: at(10) });
		const card = await memberCardOf(user.steamId);
		expect(card).toEqual({
			finish: "gold",
			firstSignInAt: at(1).toISOString(),
			name: "Scout",
			number: 1,
			role: "Player",
			steamId: user.steamId,
			total: 1,
		});
		await ProfileModel.updateOne(
			{ steamId: user.steamId },
			{ $set: { "settings.privateProfile": true } }
		);
		expect((await memberCardOf(user.steamId)).firstSignInAt).toBeNull();
	});

	test("finish by number and zero padding", () => {
		expect([1, 100, 101, 1000, 1001].map(memberFinish)).toEqual([
			"gold",
			"gold",
			"silver",
			"silver",
			"steel",
		]);
		expect([7, 42, 999, 12_345].map(padMemberNumber)).toEqual([
			"007",
			"042",
			"999",
			"12345",
		]);
	});
});
