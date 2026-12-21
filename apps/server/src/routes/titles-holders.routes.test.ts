// GET /api/titles/holders through the real app: one row per title held right
// now, earned titles first (rarest, then newest), then the region owners and
// the titles of the day; private holders counted but never named; status
// titles (roles, Titan+) and resting or revoked titles left out.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type { TitleHolders } from "@hype/contracts/title-holders";
import { regionOwnerId } from "@hype/contracts/titles-catalog";
import { clearTestDatabase, resetTestDatabase } from "../testing/db";
import {
	call,
	DailyTitleModel,
	dayStart,
	fresh,
	MONDAY,
	mongoose,
	type Signed,
	signIn,
	TODAY,
} from "./titles.harness";

const { TitleGrantModel } = await import("@hype/db");
const { ensureTitleDefinition } = await import("../services/titles/grants");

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

/** A catalogue title held now: today's for a daily one, this week's for a region. */
const heldNow = (
	player: Signed | null,
	titleId: string,
	extra: Record<string, unknown> = {}
) => {
	const week = titleId.startsWith("region-owner:");
	const day = week ? MONDAY : TODAY;
	const startsAt = dayStart(day);
	return {
		awardedAt: startsAt,
		boostPct: 0,
		day,
		endsAt: new Date(startsAt.getTime() + (week ? 7 : 1) * DAY_MS),
		period: week ? "week" : "day",
		startsAt,
		steamId: player?.steamId ?? null,
		titleId,
		userId: player?.userId ?? null,
		value: 10,
		...extra,
	};
};

/** An earned title (`key`) handed to `players`, the first one `hoursAgo` hours ago. */
async function grant(
	key: string,
	text: string,
	players: Signed[],
	hoursAgo = 1
) {
	await ensureTitleDefinition({ color: "#e7b53b", key, text });
	await TitleGrantModel.collection.insertMany(
		players.map((player, i) => ({
			_id: new mongoose.Types.ObjectId(),
			grantedAt: new Date(Date.now() - (hoursAgo - i) * 3_600_000),
			key,
			removedAt: null,
			serial: null,
			source: "test",
			userId: player.userId,
		}))
	);
}

const holdersFor = async (query = "") => {
	const res = await call("GET", `/api/titles/holders${query}`);
	expect(res.status).toBe(200);
	return (await res.json()) as TitleHolders;
};

describe("GET /api/titles/holders", () => {
	test("earned titles first, rarest then newest, then region owners and titles of the day", async () => {
		const [a, b, c, d] = await Promise.all([
			signIn(),
			signIn(),
			signIn(),
			signIn(),
		]);
		const hidden = await signIn("user", {
			settings: { privateProfile: true },
		});
		await grant("event.legend-slayer", "Legend Slayer", [a, b, hidden], 5);
		await grant("event.legend-of-titan", "Legend of Titan", [c], 9);
		await grant("season.2026-s1.top1", "Season 1 Champion", [d], 30);
		// A status title, not listed.
		await grant("role.admin", "Admin", [a]);
		await DailyTitleModel.collection.insertMany([
			heldNow(b, "fast-learner"),
			heldNow(hidden, "gift-giver"),
			heldNow(c, regionOwnerId("sea")),
			// Not listed: revoked, resting.
			heldNow(d, "arms-dealer", { revokedAt: new Date() }),
			heldNow(null, "helping-hand"),
		]);

		const list = await holdersFor();
		expect(list.total).toBe(6);
		expect(list.rows.map((r) => [r.kind, r.id, r.count])).toEqual([
			["season", "season.2026-s1.top1", 1],
			["event", "event.legend-of-titan", 1],
			["event", "event.legend-slayer", 3],
			["region", regionOwnerId("sea"), 1],
			["daily", "gift-giver", 1],
			["daily", "fast-learner", 1],
		]);
		const [, , slayer, region, gift] = list.rows;
		expect(slayer?.name).toBe("Legend Slayer");
		expect(slayer?.itemId).toBeString();
		expect(slayer?.color).toBe("E7B53B");
		// Newest holder first; the private one is counted, not named.
		expect(slayer?.holders.map((h) => h.player.steamId)).toEqual([
			b.steamId,
			a.steamId,
		]);
		expect(gift?.holders).toEqual([]);
		expect(gift?.until).toBeString();
		expect(region?.holders[0]?.player.steamId).toBe(c.steamId);
		expect(JSON.stringify(list)).not.toContain(hidden.steamId);

		const short = await holdersFor("?limit=3&holders=1");
		expect(short.total).toBe(6);
		expect(short.rows).toHaveLength(3);
		expect(short.rows[2]?.holders).toHaveLength(1);
	});

	test("a title of the day or region owner with its board grant shows once (#1167)", async () => {
		const [a, b, c] = await Promise.all([signIn(), signIn(), signIn()]);
		// The holder of a board title also holds its grant (board-items.ts).
		await grant("leaderboard.daily.gift-giver", "Gift Giver", [a]);
		await grant("leaderboard.region.sea", "SEA Owner", [b]);
		// Other leaderboard results stay listed.
		await grant("leaderboard.weekly.top1", "Weekly Champion", [c]);
		await DailyTitleModel.collection.insertMany([
			heldNow(a, "gift-giver"),
			heldNow(b, regionOwnerId("sea")),
		]);

		const list = await holdersFor();
		expect(list.rows.map((r) => [r.kind, r.id])).toEqual([
			["leaderboard", "leaderboard.weekly.top1"],
			["region", regionOwnerId("sea")],
			["daily", "gift-giver"],
		]);
		expect(list.total).toBe(3);
		expect(list.rows[2]?.icon).toBeString();
	});

	test("the query is checked", async () => {
		const statuses = await Promise.all(
			["?limit=0", "?limit=101", "?holders=0", "?holders=25"].map(
				async (query) =>
					(await call("GET", `/api/titles/holders${query}`)).status
			)
		);
		expect(statuses).toEqual([400, 400, 400, 400]);
	});

	test("nobody holds a title", async () => {
		expect(await holdersFor()).toEqual({ rows: [], total: 0 });
	});
});
