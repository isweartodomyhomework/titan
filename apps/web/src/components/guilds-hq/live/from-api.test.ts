/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { GuildContractWeek } from "@hype/contracts/guild-contracts";
import type { GuildDetail, GuildSummary } from "@hype/contracts/guilds";

import { activityFrom } from "./activity-from";
import { boardFromList } from "./board-from-list";

const day = (n: number) => new Date(Date.UTC(2026, 11, n)).toISOString();

const member = (
	userId: string,
	joinedAt: string
): GuildDetail["members"][number] => ({
	avatar: "",
	hoursPlayed: null,
	joinedAt,
	level: 1,
	name: `Player ${userId}`,
	nameColor: "",
	rank: "member",
	steamId: `s${userId}`,
	userId,
	xp: 0,
});

const picked = (
	contractId: string,
	pickedAt: string,
	by: string | null
): GuildContractWeek["contracts"][number] => ({
	cap: 100,
	category: "job",
	completed: false,
	contractId,
	contributors: 0,
	description: "",
	goal: 500,
	medal: null,
	mine: null,
	minimum: 10,
	name: `Contract ${contractId}`,
	pickedAt,
	pickedBy: by
		? { avatar: "", name: `Player ${by}`, steamId: `s${by}`, userId: by }
		: null,
	pinned: false,
	progress: 0,
	qualified: 0,
	tasks: [],
	top: [],
});

const week = (
	contracts: GuildContractWeek["contracts"]
): GuildContractWeek => ({
	canManage: false,
	contracts,
	picksMax: 3,
	weekEnd: day(21),
	weekStart: day(14),
});

describe("the log from members and picks", () => {
	test("joins and picks, newest first", () => {
		const log = activityFrom(
			[member("1", day(1)), member("2", day(15))],
			week([picked("a", day(14), "1")])
		);
		expect(log.map((e) => e.id)).toEqual(["joined-2", "picked-a", "joined-1"]);
		expect(log[1]).toMatchObject({ contract: "Contract a", kind: "picked" });
	});

	test("a visitor's log has the joins only, and a pick by nobody is left out", () => {
		expect(activityFrom([member("1", day(1))], null)).toHaveLength(1);
		expect(
			activityFrom([member("1", day(1))], week([picked("a", day(14), null)]))
		).toHaveLength(1);
	});

	test("keeps the eight newest", () => {
		const many = Array.from({ length: 12 }, (_, i) =>
			member(String(i), day(i + 1))
		);
		const log = activityFrom(many, null);
		expect(log).toHaveLength(7);
		expect(log[0]?.id).toBe("joined-11");
	});
});

const guild = (id: string, position: number | null): GuildSummary => ({
	color: "#6366f1",
	createdAt: day(1),
	emblem: "star",
	id,
	joinMode: "open",
	memberCap: 25,
	memberCount: 7,
	name: `Guild ${id}`,
	playtimeHours: 40.4,
	position,
	score: 9000,
	tag: id.toUpperCase(),
});

describe("the board from the guild list", () => {
	test("rows carry the API's numbers and no weekly part", () => {
		const { mine, rows } = boardFromList([guild("a", 1)], guild("b", 9));
		expect(rows[0]).toMatchObject({
			hours: 40.4,
			memberCount: 7,
			position: 1,
			score: 9000,
			seats: 25,
		});
		for (const key of ["counted", "level", "positionYesterday"]) {
			expect(key in (rows[0] ?? {})).toBe(false);
		}
		expect(mine?.position).toBe(9);
	});

	test("search results have no place and are kept", () => {
		const { mine, rows } = boardFromList([guild("a", null)], null);
		expect(rows).toHaveLength(1);
		expect(rows[0]?.position).toBeNull();
		expect(mine).toBeNull();
	});
});
