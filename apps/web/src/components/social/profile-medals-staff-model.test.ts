import { describe, expect, test } from "bun:test";
import type { ContributorLevel } from "@hype/contracts/contributor-levels";

import {
	contributorShelf,
	staffLevelShelves,
	teamShelf,
} from "./profile-medals-staff-model";

const builder: ContributorLevel = {
	completedIssues: 3,
	level: 3,
	mergedPrs: 4,
	name: "Builder",
	next: { name: "Engineer", points: 40 },
	points: 15,
};

describe("Team levels shelf", () => {
	// Level 9 runs from 3,600 to 4,500 XP: 3,825 is a quarter of the way.
	const shelf = teamShelf({
		level: 9,
		rank: "warden",
		rankName: "Warden",
		xp: 3825,
	});

	test("every rank reached, the current one first with its level", () => {
		expect(shelf?.title).toBe("Team levels");
		expect(shelf?.items.map((i) => i.caption)).toEqual([
			"Warden Lv 9",
			"Recruit",
		]);
		expect(shelf?.items[0]?.target).toEqual({
			kind: "admin",
			level: 9,
			rank: "warden",
		});
		expect(shelf?.items[1]?.target).toEqual({ kind: "admin", rank: "recruit" });
	});

	test("the current rank shows the way to the next level and rank", () => {
		const warden = shelf?.items[0]?.inspection;
		expect(warden?.tier).toBe("Team rank 2 of 6");
		expect(warden?.range).toBe("Team levels 5 to 9");
		expect(warden?.standing).toContain("team level 9");
		expect(warden?.next).toBe(
			"675 team XP to team level 10. Sentinel from team level 10."
		);
		expect(warden?.percent).toBe(25);
	});

	test("a rank passed says so, without progress", () => {
		const recruit = shelf?.items[1]?.inspection;
		expect(recruit?.range).toBe("Team levels 1 to 4");
		expect(recruit?.next).toBe("Passed: Warden now.");
		expect(recruit?.percent).toBeNull();
	});

	test("a hidden level shows the rank alone", () => {
		const hidden = teamShelf({ rank: "sentinel", rankName: "Sentinel" });
		expect(hidden?.items.map((i) => i.caption)).toEqual([
			"Sentinel",
			"Warden",
			"Recruit",
		]);
		expect(hidden?.items[0]?.inspection.standing).toBe("Sentinel rank");
		expect(hidden?.items[0]?.inspection.next).toBe(
			"Marshal from team level 15."
		);
		expect(hidden?.items[0]?.inspection.percent).toBeNull();
	});

	test("the top rank has no rank after it", () => {
		const top = teamShelf({ level: 31, rank: "paragon", rankName: "Paragon" });
		expect(top?.items).toHaveLength(6);
		expect(top?.items[0]?.inspection.range).toBe("Team level 30 and up");
		expect(top?.items[0]?.inspection.next).toBe("The top team rank.");
	});
});

describe("Contributor levels shelf", () => {
	const shelf = contributorShelf(builder);

	test("every level reached, the current one first", () => {
		expect(shelf?.title).toBe("Contributor levels");
		expect(shelf?.items.map((i) => i.caption)).toEqual([
			"Builder Lv 3",
			"Tinkerer Lv 2",
			"Contributor Lv 1",
		]);
	});

	test("points, ranges and the next level", () => {
		const [current, tinkerer, first] = shelf?.items ?? [];
		expect(current?.inspection.tier).toBe("Contributor level 3 of 5");
		expect(current?.inspection.range).toBe("15 to 39 points");
		expect(current?.inspection.standing).toBe(
			"15 points: 4 merged pull requests and 3 completed issues"
		);
		expect(current?.inspection.next).toBe("25 points to Engineer.");
		expect(current?.inspection.percent).toBe(0);
		expect(tinkerer?.inspection.range).toBe("5 to 14 points");
		expect(tinkerer?.inspection.next).toBe("Passed: Builder now.");
		expect(first?.inspection.range).toBe("1 to 4 points");
	});

	test("the top level", () => {
		const top = contributorShelf({
			completedIssues: 10,
			level: 5,
			mergedPrs: 40,
			name: "Architect",
			next: null,
			points: 130,
		});
		expect(top?.items[0]?.inspection.range).toBe("100 points and up");
		expect(top?.items[0]?.inspection.next).toBe("The top contributor level.");
		expect(top?.items[0]?.inspection.percent).toBeNull();
	});
});

test("a player with neither has no level shelves", () => {
	expect(
		staffLevelShelves({ adminBadge: null, contributorLevel: null })
	).toEqual([]);
	expect(
		staffLevelShelves({
			adminBadge: { rank: "recruit", rankName: "Recruit" },
			contributorLevel: builder,
		}).map((s) => s.id)
	).toEqual(["team", "contributor"]);
});
