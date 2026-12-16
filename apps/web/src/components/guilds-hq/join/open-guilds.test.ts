import { describe, expect, test } from "bun:test";

import type { BoardRow } from "../types";
import { OPEN_GUILDS_SHOWN, openGuilds } from "./open-guilds";

const row = (
	tag: string,
	joinMode: BoardRow["joinMode"],
	memberCount = 3
): BoardRow => ({
	createdAt: "2026-12-16T00:00:00.000Z",
	guild: { color: "#64748b", emblem: "skull", id: tag, name: tag, tag },
	joinMode,
	memberCount,
	position: 1,
	score: 0,
	seats: 25,
});

const tags = (rows: BoardRow[]) => rows.map((r) => r.guild.tag);

describe("guilds to join now", () => {
	test("open ones first, then the ones that take requests", () => {
		expect(
			tags(
				openGuilds([
					row("ASK", "request"),
					row("INV", "invite"),
					row("OPEN", "open"),
				])
			)
		).toEqual(["OPEN", "ASK"]);
	});

	test("a full guild is left out, and the list stays short", () => {
		expect(openGuilds([row("FULL", "open", 25)])).toEqual([]);
		const many = Array.from({ length: 9 }, (_, i) => row(`G${i}`, "open"));
		expect(openGuilds(many)).toHaveLength(OPEN_GUILDS_SHOWN);
	});
});
