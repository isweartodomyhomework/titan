import { describe, expect, test } from "bun:test";

import { NO_GAME_ADMIN_BADGE } from "../../titles/game-tag";
import { gameRoleBadges } from "./chat-icons";

const WARDEN = { level: 7, rank: "warden", rankName: "Warden" };
const PARAGON = { level: 9, rank: "paragon", rankName: "Paragon" };

describe("game chat icons (#1241, #1242, #1308)", () => {
	test("chat shows no admin or contributor level, only the role's star", () => {
		const { adminBadge, chatIcons } = gameRoleBadges({
			adminBadge: PARAGON,
			choices: {},
			contributorLevel: 5,
			role: "root",
		});
		expect(adminBadge).toEqual(PARAGON);
		expect(chatIcons).toEqual({
			contributor: [],
			staff: [{ color: "EB2B2B", glyph: "★" }],
		});
		const mod = gameRoleBadges({
			adminBadge: WARDEN,
			choices: null,
			contributorLevel: 4,
			role: "mod",
		});
		expect(mod.chatIcons).toEqual({
			contributor: [],
			staff: [{ color: "4169E1", glyph: "★" }],
		});
	});

	test("players and contributors wear no chat icon", () => {
		const player = gameRoleBadges({
			adminBadge: NO_GAME_ADMIN_BADGE,
			choices: null,
			contributorLevel: 3,
			role: "user",
		});
		expect(player.chatIcons).toEqual({ contributor: [], staff: [] });
	});

	test("a hidden admin level sends no admin badge", () => {
		const { adminBadge, chatIcons } = gameRoleBadges({
			adminBadge: WARDEN,
			choices: { hideAdminLevel: true, hideContributorLevel: true },
			contributorLevel: 5,
			role: "mod",
		});
		expect(adminBadge).toEqual(NO_GAME_ADMIN_BADGE);
		expect(chatIcons.staff).toEqual([{ color: "4169E1", glyph: "★" }]);
		expect(chatIcons.contributor).toEqual([]);
	});

	test("undercover staff show no icon and no admin badge", () => {
		expect(
			gameRoleBadges({
				adminBadge: WARDEN,
				choices: { undercover: true },
				contributorLevel: 3,
				role: "admin",
			})
		).toEqual({
			adminBadge: NO_GAME_ADMIN_BADGE,
			chatIcons: { contributor: [], staff: [] },
		});
	});
});
