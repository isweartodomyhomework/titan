/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type {
	BrowserResponse,
	LivePlayer,
	ServerState,
	ServerView,
} from "@/components/servers/types";

import { friendsPlaying } from "./friends";

const player = (steamId: string): LivePlayer => ({
	avatar: "",
	className: "scout",
	country: null,
	level: 1,
	name: `Player ${steamId}`,
	plus: false,
	profileId: null,
	sessionMinutes: 5,
	steamId,
	team: "red",
});

const server = (
	id: string,
	steamIds: string[],
	{ live = true, up = true }: { live?: boolean; up?: boolean } = {}
): ServerView =>
	({
		connectUrl: `steam://connect/${id}:27015`,
		id,
		live,
		players: steamIds.map(player),
		serverId: id,
		state: up ? ({ hostname: `Server ${id}` } as ServerState) : null,
	}) as ServerView;

const browser = (servers: ServerView[]): BrowserResponse => ({
	countries: {},
	dailyRaid: null,
	region: "",
	regions: [],
	revision: 0,
	sections: [],
	servers,
	statusKnown: true,
	updatedAt: "2026-12-19T00:00:00.000Z",
});

describe("friendsPlaying", () => {
	test("keeps followed players on live servers, in the list's order", () => {
		const rows = friendsPlaying(
			["b", "c", "x"],
			browser([server("1", ["a", "b"]), server("2", ["c", "d"])])
		);
		expect(rows.map((row) => [row.player.steamId, row.server.id])).toEqual([
			["b", "1"],
			["c", "2"],
		]);
	});

	test("leaves out servers that are not live or have no state", () => {
		const rows = friendsPlaying(
			["a", "b"],
			browser([
				server("1", ["a"], { live: false }),
				server("2", ["b"], { up: false }),
			])
		);
		expect(rows).toEqual([]);
	});

	test("lists a player once", () => {
		const rows = friendsPlaying(
			["a"],
			browser([server("1", ["a"]), server("2", ["a"])])
		);
		expect(rows).toHaveLength(1);
		expect(rows[0]?.server.id).toBe("1");
	});

	test("nothing without a list or without follows", () => {
		expect(friendsPlaying(["a"], null)).toEqual([]);
		expect(friendsPlaying([], browser([server("1", ["a"])]))).toEqual([]);
	});
});
