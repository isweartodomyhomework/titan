import { describe, expect, test } from "bun:test";

import { legendBadgeTier } from "@hype/contracts/legends-badges";

import { legendBadgeGrants } from "./badges";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";

const players = (count: number, damage = 10) =>
	Array.from({ length: count }, (_, i) => ({
		damage: damage + count - i,
		steamId: `7656119810000${String(i).padStart(4, "0")}`,
	}));

describe("legendBadgeTier", () => {
	test("one defeat with a low place is Bronze", () => {
		expect(legendBadgeTier(1, 40)).toBe(0);
		expect(legendBadgeTier(1, null)).toBe(0);
	});
	test("repeat defeats raise the tier", () => {
		expect(legendBadgeTier(2, 40)).toBe(1);
		expect(legendBadgeTier(3, 40)).toBe(2);
		expect(legendBadgeTier(9, 40)).toBe(2);
	});
	test("a top place raises the tier", () => {
		expect(legendBadgeTier(1, 10)).toBe(1);
		expect(legendBadgeTier(1, 3)).toBe(2);
		expect(legendBadgeTier(1, 1)).toBe(2);
	});
});

describe("legendBadgeGrants", () => {
	test("everyone with damage on a beaten legend gets one badge", () => {
		const grants = legendBadgeGrants([
			{
				beatenAt: new Date("2026-12-20T12:00:00Z"),
				players: [
					{ damage: 500, steamId: A },
					{ damage: 200, steamId: B },
					{ damage: 0, steamId: C },
				],
			},
		]);
		expect(grants.map((g) => g.steamId).sort()).toEqual([A, B]);
		const a = grants.find((g) => g.steamId === A);
		expect(a).toMatchObject({ bestRank: 1, defeats: 1, tier: 2 });
	});

	test("repeat defeats count once each and keep the best place", () => {
		const first = new Date("2026-12-20T12:00:00Z");
		const second = new Date("2027-01-20T12:00:00Z");
		const grants = legendBadgeGrants([
			{ beatenAt: first, players: [...players(20), { damage: 1, steamId: A }] },
			{
				beatenAt: second,
				players: [...players(20), { damage: 2, steamId: A }],
			},
		]);
		const a = grants.find((g) => g.steamId === A);
		expect(a).toMatchObject({ bestRank: 21, defeats: 2, tier: 1 });
		expect(a?.lastBeatenAt).toEqual(second);
		// One grant per player, never two for the same legend.
		expect(new Set(grants.map((g) => g.steamId)).size).toBe(grants.length);
	});

	test("tied damage shares a place", () => {
		const grants = legendBadgeGrants([
			{
				beatenAt: new Date("2026-12-20T12:00:00Z"),
				players: [
					...players(5, 1000),
					{ damage: 100, steamId: A },
					{ damage: 100, steamId: B },
				],
			},
		]);
		expect(grants.find((g) => g.steamId === A)?.bestRank).toBe(6);
		expect(grants.find((g) => g.steamId === B)?.bestRank).toBe(6);
	});
});
