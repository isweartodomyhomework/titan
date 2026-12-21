// The rank names players see (#1298): one map for the site, the server's
// sentences, the API docs and the Discord bot. Stored ranks never change.
import { describe, expect, test } from "bun:test";

import { GUILD_RANK_LABELS, GUILD_RANKS } from "./guilds-limits";

describe("GUILD_RANK_LABELS", () => {
	test("Guildmaster, Officer and Member for the stored ranks", () => {
		expect(GUILD_RANK_LABELS).toEqual({
			member: "Member",
			officer: "Officer",
			owner: "Guildmaster",
		});
	});

	test("every stored rank has a name and no name repeats", () => {
		const names = GUILD_RANKS.map((r) => GUILD_RANK_LABELS[r]);
		expect(names.every(Boolean)).toBe(true);
		expect(new Set(names).size).toBe(GUILD_RANKS.length);
	});

	test("stored ranks stay owner, officer and member", () => {
		expect([...GUILD_RANKS]).toEqual(["owner", "officer", "member"]);
	});
});
