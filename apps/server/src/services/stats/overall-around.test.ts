// bun test apps/server/src/services/stats/overall-around.test.ts
// "Around you" on the overall board (#156): the same order and ranks as the
// board, up to 5 places above the player, and the scope's own ranks.
import { describe, expect, test } from "bun:test";

import { overallLeaderboard } from "./leaderboards";
import { overallAround } from "./overall-around";
import type { Scope } from "./scope";
import { makeProfile, setupStatsDatabase } from "./stats.fixtures";

setupStatsDatabase();

const SG: Scope = { code: "SG", kind: "country" };
const GLOBAL: Scope = { kind: "global" };

const names = (rows: { player: { name: string } }[]) =>
	rows.map((r) => r.player.name);

/** `count` players named p1..pN with falling XP (p1 the most). */
function ladder(count: number, country = "SG") {
	return Promise.all(
		Array.from({ length: count }, (_, index) =>
			makeProfile({
				country,
				name: `p${index + 1}`,
				score: 10_000 - (index + 1) * 10,
			})
		)
	);
}

describe("overall around you", () => {
	test("5 above, the player, 4 below, with the board's ranks", async () => {
		const players = await ladder(20);
		const me = players.at(11);
		if (!me) {
			throw new Error("seed");
		}
		const rows = await overallAround(me, GLOBAL);
		expect(rows.map((r) => r.rank)).toEqual([
			7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
		]);
		expect(rows[5]?.player.name).toBe("p12");
		const board = await overallLeaderboard(20);
		expect(names(rows)).toEqual(names(board.slice(6, 16)));
	});

	test("fewer above at the top, fewer below at the bottom", async () => {
		const players = await ladder(12);
		const [first] = players;
		const last = players.at(-1);
		if (!(first && last)) {
			throw new Error("seed");
		}
		const top = await overallAround(first, GLOBAL);
		expect(top.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
		const bottom = await overallAround(last, GLOBAL);
		expect(bottom.map((r) => r.rank)).toEqual([7, 8, 9, 10, 11, 12]);
	});

	test("ties on XP keep the board's _id order", async () => {
		const a = await makeProfile({ name: "a", score: 500 });
		const b = await makeProfile({ name: "b", score: 500 });
		const c = await makeProfile({ name: "c", score: 500 });
		const rows = await overallAround(b, GLOBAL);
		expect(names(rows)).toEqual(["a", "b", "c"]);
		expect(rows.map((r) => r.rank)).toEqual([1, 2, 3]);
		expect(names(await overallAround(c, GLOBAL))).toEqual(["a", "b", "c"]);
		expect((await overallAround(a, GLOBAL))[0]?.player.name).toBe("a");
	});

	test("a country ranks its own players and carries the Global place", async () => {
		await makeProfile({ country: "DE", name: "de", score: 9000 });
		const sg = await makeProfile({ country: "SG", name: "sg", score: 100 });
		const legacy = await makeProfile({
			country: "Singapore",
			name: "sg-legacy",
			score: 200,
		});
		const rows = await overallAround(sg, SG);
		expect(names(rows)).toEqual(["sg-legacy", "sg"]);
		expect(rows.map((r) => r.rank)).toEqual([1, 2]);
		expect(rows[1]?.globalRank).toBe(3);
		expect(
			await overallAround(legacy, { kind: "region", region: "eu" })
		).toEqual([]);
	});
});
