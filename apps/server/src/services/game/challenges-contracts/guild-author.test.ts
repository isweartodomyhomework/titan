import { describe, expect, it } from "bun:test";

import { guildAuthor } from "./guild-author";
import { SIDE_CONTRACT_AUTHOR } from "./side-contracts-data";

// titantf/titan#980: side contracts come from the player's own guild.
const guild = { color: "#ffffff", name: "Night Owls", tag: "OWL" };

describe("guildAuthor", () => {
	it("shows the player's guild with its tag", () => {
		expect(guildAuthor(SIDE_CONTRACT_AUTHOR, guild)).toBe("[OWL] Night Owls");
	});

	it("keeps Titan Guild for a player in no guild", () => {
		expect(guildAuthor(SIDE_CONTRACT_AUTHOR, null)).toBe(SIDE_CONTRACT_AUTHOR);
	});

	it("leaves other authors alone", () => {
		expect(guildAuthor("Saxton Hale", guild)).toBe("Saxton Hale");
	});

	it("fits the plugin's author buffer", () => {
		const long = { ...guild, name: "ü".repeat(80) };
		expect([...guildAuthor(SIDE_CONTRACT_AUTHOR, long)].length).toBe(40);
	});
});
