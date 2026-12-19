import { describe, expect, test } from "bun:test";

import { type PlusDiscord, plusDiscordLine } from "./plus-discord-line";

const view = (over: Partial<PlusDiscord>): PlusDiscord => ({
	linkEnabled: true,
	linked: null,
	plusActive: false,
	role: null,
	...over,
});

describe("plusDiscordLine (#964)", () => {
	test("not signed in: sign in and link", () => {
		expect(plusDiscordLine(false, null)).toEqual({
			actions: ["sign-in"],
			done: false,
			name: null,
			text: "Sign in and link Discord to get the Titan+ role.",
		});
	});

	test("signed in, still loading: nothing made up", () => {
		expect(plusDiscordLine(true, null)).toBeNull();
	});

	test("signed in, not linked: a Link Discord button, none when linking is off", () => {
		expect(plusDiscordLine(true, view({}))?.actions).toEqual(["link"]);
		expect(plusDiscordLine(true, view({ linkEnabled: false }))).toBeNull();
	});

	test("linked, no Titan+: the name and how to get the role", () => {
		expect(
			plusDiscordLine(true, view({ linked: { username: "scout" } }))
		).toEqual({
			actions: [],
			done: false,
			name: "Linked as scout",
			text: "Get Titan+ to receive the role.",
		});
	});

	test("linked with Titan+: the role as the bot last reported it", () => {
		const linked = { linked: { username: null }, plusActive: true };
		const given = plusDiscordLine(true, view({ ...linked, role: "given" }));
		expect(given).toMatchObject({
			actions: [],
			done: true,
			name: "Discord linked",
			text: "Titan+ role given.",
		});
		expect(
			plusDiscordLine(true, view({ ...linked, role: "pending" }))?.actions
		).toEqual(["check"]);
		expect(
			plusDiscordLine(true, view({ ...linked, role: "absent" }))?.actions
		).toEqual(["join", "check"]);
		expect(
			plusDiscordLine(true, view({ ...linked, role: "off" }))
		).toMatchObject({ actions: [], done: false });
	});
});
