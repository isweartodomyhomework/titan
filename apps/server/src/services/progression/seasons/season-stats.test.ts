// Season stat boards (#472) and "around you" (#156): a board per season stat,
// stats on every row, stat-only rows kept off the XP board, frozen seasons,
// the window around the viewer and the routes. Shared setup in
// seasons.fixtures.ts.
import { beforeAll, describe, expect, test } from "bun:test";
import type {
	SeasonAroundResponse,
	SeasonLeaderboardResponse,
} from "@hype/contracts/progression";
import {
	SEASON_STAT_KEYS,
	type SeasonStatKey,
} from "@hype/contracts/progression-season-stats";
import type { mongoose } from "@hype/db";
import { Hono } from "hono";

import type { AppEnv } from "../../../lib/http";
import { FREEZE_GRACE_MS, runSeasonRollover } from "./freeze";
import { AROUND_SIZE, seasonAround, seasonLeaderboard } from "./leaderboard";
import {
	DEC_2026,
	give,
	makePlayer,
	NOV_2026,
	S1_END,
	setupSeasonsDatabase,
} from "./seasons.fixtures";
import { mySeason } from "./standing";
import { addSeasonStats } from "./xp";

setupSeasonsDatabase();

type Player = Awaited<ReturnType<typeof makePlayer>>;

function count(
	p: Player,
	inc: Partial<Record<SeasonStatKey, number>>,
	now = NOV_2026
) {
	return addSeasonStats({ inc, now, steamId: p.steamId, userId: p.userId });
}

const ids = (res: { items: { player: { steamId: string } }[] } | null) =>
	res?.items.map((r) => r.player.steamId);
const ranks = (res: { items: { rank: number }[] } | null) =>
	res?.items.map((r) => r.rank);

describe("stat boards", () => {
	test("a stat board ranks by the stat with shared ranks, only players with more than 0, every stat on every row", async () => {
		const a = await makePlayer({ country: "DE" });
		const b = await makePlayer({ country: "DE" });
		const c = await makePlayer({ country: "SG" });
		const d = await makePlayer({ country: "SG" });
		const statOnly = await makePlayer({ country: "DE" });
		await give(a, 100);
		await give(b, 300);
		await give(c, 50);
		await give(d, 10);
		await count(a, { damage: 1200, kills: 5 });
		await count(b, { kills: 5 });
		await count(c, { deaths: 3, kills: 9 });
		await count(statOnly, { kills: 2 });

		const kills = await seasonLeaderboard(1, null, "kills");
		expect(kills?.stat).toBe("kills");
		expect(ids(kills)).toEqual([
			c.steamId,
			a.steamId,
			b.steamId,
			statOnly.steamId,
		]);
		expect(ranks(kills)).toEqual([1, 2, 2, 4]);
		expect(kills?.items.map((r) => r.value)).toEqual([9, 5, 5, 2]);
		const first = kills?.items[0];
		expect(Object.keys(first?.stats ?? {}).sort()).toEqual(
			[...SEASON_STAT_KEYS].sort()
		);
		expect(first?.stats).toMatchObject({ damage: 0, deaths: 3, kills: 9 });
		expect(first?.xp).toBe(50);

		// The XP board: unchanged order, stat-only rows left out, stats attached.
		const xp = await seasonLeaderboard(1, null);
		expect(xp?.stat).toBe("xp");
		expect(ids(xp)).toEqual([b.steamId, a.steamId, c.steamId, d.steamId]);
		expect(xp?.items.map((r) => r.value)).toEqual([300, 100, 50, 10]);
		expect(xp?.items[1]?.stats).toMatchObject({ damage: 1200, kills: 5 });
		expect(xp?.items[3]?.stats.kills).toBe(0);
		expect((await mySeason(String(statOnly.userId))).standing).toBeNull();

		// A country board; the stat-only row has no country yet.
		expect(ids(await seasonLeaderboard(1, "DE", "kills"))).toEqual([
			a.steamId,
			b.steamId,
		]);
		// Nobody has it yet: an empty board.
		expect((await seasonLeaderboard(1, null, "revives"))?.items).toEqual([]);
	});

	test("a frozen season's stat boards keep its stats; its XP board keeps the frozen ranks, with stats", async () => {
		const a = await makePlayer();
		const b = await makePlayer();
		await give(a, 500);
		await give(b, 200);
		await count(a, { healing: 300 });
		await count(b, { healing: 900, timePlayed: 7200 });
		await runSeasonRollover(new Date(S1_END.getTime() + FREEZE_GRACE_MS));
		// Season 2's stats do not move Season 1's boards.
		await count(a, { healing: 5000 }, DEC_2026);

		const healing = await seasonLeaderboard(1, null, "healing");
		expect(healing?.frozen).toBe(true);
		expect(ids(healing)).toEqual([b.steamId, a.steamId]);
		expect(healing?.items.map((r) => r.value)).toEqual([900, 300]);

		const xp = await seasonLeaderboard(1, null);
		expect(xp?.frozen).toBe(true);
		expect(ids(xp)).toEqual([a.steamId, b.steamId]);
		expect(xp?.items[1]?.stats).toMatchObject({
			healing: 900,
			timePlayed: 7200,
		});

		const live = await seasonLeaderboard(2, null, "healing");
		expect(live?.items.map((r) => r.value)).toEqual([5000]);
	});
});

describe("around you", () => {
	async function ladder(n: number): Promise<Player[]> {
		const players: Player[] = [];
		for (let i = 0; i < n; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: deterministic setup
			const p = await makePlayer({ country: "DE" });
			await give(p, 10_000 - i * 100);
			players.push(p);
		}
		return players;
	}
	const viewer = (p: Player | undefined) => String(p?.userId);

	test("up to 5 above, the viewer, then below: 10 rows, fewer at the bottom", async () => {
		const players = await ladder(15);
		const mid = await seasonAround(1, viewer(players[9]), null);
		expect(mid?.items).toHaveLength(AROUND_SIZE);
		expect(ranks(mid)).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
		expect(mid?.items[5]?.player.steamId).toBe(players[9]?.steamId);

		const top = await seasonAround(1, viewer(players[0]), null);
		expect(ranks(top)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

		const bottom = await seasonAround(1, viewer(players[14]), null);
		expect(ranks(bottom)).toEqual([10, 11, 12, 13, 14, 15]);

		// The country board ranks inside the country; another country: nothing.
		expect(ranks(await seasonAround(1, viewer(players[2]), "DE"))).toEqual([
			1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
		]);
		expect((await seasonAround(1, viewer(players[2]), "SG"))?.items).toEqual(
			[]
		);
		expect(await seasonAround(9, viewer(players[0]), null)).toBeNull();
	});

	test("ties share the rank in the window; no row or a 0 value gives nothing", async () => {
		const players: Player[] = [];
		for (const kills of [10, 9, 9, 9, 9, 9, 9, 8]) {
			// biome-ignore lint/performance/noAwaitInLoops: deterministic setup
			const p = await makePlayer();
			await count(p, { kills });
			players.push(p);
		}
		const last = await seasonAround(1, viewer(players[7]), null, "kills");
		expect(ranks(last)).toEqual([2, 2, 2, 2, 2, 8]);
		expect(last?.items.at(-1)?.value).toBe(8);

		const none = await makePlayer();
		expect((await seasonAround(1, viewer(none), null, "kills"))?.items).toEqual(
			[]
		);
		// Kills but no XP: on the kills board, not on the XP board.
		expect((await seasonAround(1, viewer(players[0]), null))?.items).toEqual(
			[]
		);
		expect(
			(await seasonAround(1, viewer(players[0]), null, "deaths"))?.items
		).toEqual([]);
	});

	test("a frozen season's XP board uses the final ranks", async () => {
		const players = await ladder(8);
		await runSeasonRollover(new Date(S1_END.getTime() + FREEZE_GRACE_MS));
		await give(players[7] as Player, 99_999, DEC_2026);
		const past = await seasonAround(1, viewer(players[7]), null);
		expect(ranks(past)).toEqual([3, 4, 5, 6, 7, 8]);
		expect(past?.items.at(-1)?.xp).toBe(10_000 - 7 * 100);
	});
});

describe("routes", () => {
	let app: Hono<AppEnv>;

	beforeAll(async () => {
		// Imported here, after the file's own connection: lib/http opens the
		// app's database connection on import when there is none.
		const { noStoreByDefault, onError } = await import("../../../lib/http");
		const { seasonsRoutes } = await import(
			"../../../routes/progression/seasons"
		);
		app = new Hono<AppEnv>();
		app.use(noStoreByDefault);
		app.use(async (c, next) => {
			const id = c.req.header("x-test-user");
			c.set(
				"user",
				id
					? ({ id, role: "user" } as unknown as NonNullable<
							AppEnv["Variables"]["user"]
						>)
					: null
			);
			await next();
		});
		app.route("/api/progression/seasons", seasonsRoutes);
		app.onError(onError);
	}, 60_000);

	const get = (path: string, user?: mongoose.Types.ObjectId) =>
		app.request(`/api/progression/seasons${path}`, {
			headers: user ? { "x-test-user": String(user) } : {},
		});

	test("?stat= picks the board; an unknown stat is refused", async () => {
		const a = await makePlayer();
		await give(a, 100);
		await count(a, { captures: 4 });
		const res = await get("/1/leaderboard?stat=captures");
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe(
			"public, max-age=60, stale-while-revalidate=300"
		);
		const body = (await res.json()) as SeasonLeaderboardResponse;
		expect(body.stat).toBe("captures");
		expect(body.items[0]).toMatchObject({ rank: 1, value: 4, xp: 100 });
		expect((await get("/1/leaderboard?stat=nope")).status).toBe(400);
		const xp = (await (
			await get("/1/leaderboard")
		).json()) as SeasonLeaderboardResponse;
		expect(xp.stat).toBe("xp");
	});

	test("/around is for the signed-in viewer and never publicly cached", async () => {
		const a = await makePlayer();
		const b = await makePlayer();
		await give(a, 100);
		await give(b, 50);
		expect((await get("/1/around")).status).toBe(401);

		const res = await get("/1/around", b.userId);
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe("private, no-store");
		const body = (await res.json()) as SeasonAroundResponse;
		expect(ids(body)).toEqual([a.steamId, b.steamId]);

		const kills = (await (
			await get("/1/around?stat=kills", b.userId)
		).json()) as SeasonAroundResponse;
		expect(kills.items).toEqual([]);
		expect((await get("/9/around", b.userId)).status).toBe(404);
		expect((await get("/1/around?stat=nope", b.userId)).status).toBe(400);
	});
});
