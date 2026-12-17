// GET /api/titles/board through the real app: players ranked by titles
// earned, the tie rules, what does not count, the privacy rule and the
// viewer's own place.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type { TitlesBoard } from "@hype/contracts/titles-board";
import { clearTestDatabase, resetTestDatabase } from "../testing/db";
import {
	addDays,
	call,
	DailyTitleModel,
	dayStart,
	fresh,
	type Signed,
	signIn,
	TODAY,
} from "./titles.harness";

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	fresh();
});

afterAll(async () => {
	await clearTestDatabase();
});

const DAY_MS = 86_400_000;

/** A title row held `daysAgo` days ago (negative: not started yet). */
const held = (
	player: Signed | null,
	titleId: string,
	daysAgo: number,
	extra: Record<string, unknown> = {}
) => {
	const day = addDays(TODAY, -daysAgo);
	const startsAt = dayStart(day);
	return {
		awardedAt: startsAt,
		boostPct: 0,
		day,
		endsAt: new Date(startsAt.getTime() + DAY_MS),
		period: "day",
		startsAt,
		steamId: player?.steamId ?? null,
		titleId,
		userId: player?.userId ?? null,
		value: 10,
		...extra,
	};
};

const boardFor = async (query = "", as?: Signed) => {
	const res = await call("GET", `/api/titles/board${query}`, as);
	expect(res.status).toBe(200);
	return (await res.json()) as TitlesBoard;
};

describe("GET /api/titles/board", () => {
	test("ranks by titles, then the rarest title, then who got there first", async () => {
		const [a, b, c, e, f] = await Promise.all([
			signIn(),
			signIn(),
			signIn(),
			signIn(),
			signIn(),
		]);
		const hidden = await signIn("user", {
			settings: { privateProfile: true },
		});
		const nobody = await signIn();
		await DailyTitleModel.collection.insertMany([
			held(a, "gift-giver", 1),
			held(a, "gift-giver", 2),
			held(a, "fast-learner", 3),
			// B and C have two each: B's clock puncher is rarer.
			held(b, "clock-puncher", 4),
			held(b, "fast-learner", 5),
			held(c, "fast-learner", 6),
			held(c, "gift-giver", 7),
			// E and F have the same one: F got it first.
			held(e, "task-master", 10),
			held(f, "task-master", 11),
			// Not counted: revoked, resting, not started yet.
			held(e, "arms-dealer", 12, { revokedAt: new Date() }),
			held(null, "helping-hand", 13),
			held(e, "crowd-pleaser", -1),
			// Most titles, but private.
			...[1, 2, 3, 4, 5].map((n) => held(hidden, "coin-shark", n)),
		]);

		const board = await boardFor("?limit=50");
		expect(board.me).toBeNull();
		expect(board.total).toBe(5);
		expect(
			board.rows.map((r) => [r.place, r.player.steamId, r.count, r.best.id])
		).toEqual([
			[1, a.steamId, 3, "gift-giver"],
			[2, b.steamId, 2, "clock-puncher"],
			[3, c.steamId, 2, "gift-giver"],
			[4, f.steamId, 1, "task-master"],
			[5, e.steamId, 1, "task-master"],
		]);
		expect(board.rows[0]?.best.times).toBe(2);
		expect(board.rows[0]?.player.name).toBeString();
		expect(board.rows[0]?.player.level).toBeNumber();
		expect(JSON.stringify(board)).not.toContain(hidden.steamId);

		expect((await boardFor("", b)).me).toEqual({ count: 2, place: 2 });
		expect((await boardFor("", hidden)).me).toEqual({ count: 5, place: 1 });
		expect((await boardFor("", nobody)).me).toEqual({ count: 0, place: null });
		expect((await boardFor("?limit=2")).rows.map((r) => r.place)).toEqual([
			1, 2,
		]);
		expect((await boardFor()).rows).toHaveLength(5);
	});

	test("the limit is checked", async () => {
		const statuses = await Promise.all(
			["0", "51", "two"].map(
				async (limit) =>
					(await call("GET", `/api/titles/board?limit=${limit}`)).status
			)
		);
		expect(statuses).toEqual([400, 400, 400]);
	});

	test("nobody has a title yet", async () => {
		expect(await boardFor()).toEqual({ me: null, rows: [], total: 0 });
	});
});
