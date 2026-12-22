import { describe, expect, test } from "bun:test";

import { NO_GAME_ADMIN_BADGE } from "../../titles/game-tag";
import { gameRoleBadges } from "./chat-icons";

const WARDEN = { level: 7, rank: "warden", rankName: "Warden" };
const PARAGON = { level: 9, rank: "paragon", rankName: "Paragon" };

const ADMIN_STAR = [{ color: "8A45EE", glyph: "★" }];
const MOD_STAR = [{ color: "3A9C30", glyph: "★" }];
const PLUS_HEART = [{ color: "EF4293", glyph: "❤" }];
const CONTRIBUTOR_DIAMOND = [{ color: "0D9488", glyph: "◆" }];

describe("game chat icons (#1241, #1242, #1308, #1342)", () => {
	test("staff wear the site's role mark and no level", () => {
		const { adminBadge, chatIcons } = gameRoleBadges({
			adminBadge: PARAGON,
			choices: {},
			contributorLevel: 0,
			role: "root",
		});
		expect(adminBadge).toEqual(PARAGON);
		expect(chatIcons).toEqual({ contributor: [], plus: [], staff: ADMIN_STAR });
		const mod = gameRoleBadges({
			adminBadge: WARDEN,
			choices: null,
			contributorLevel: 0,
			role: "mod",
		});
		expect(mod.chatIcons).toEqual({
			contributor: [],
			plus: [],
			staff: MOD_STAR,
		});
	});

	test("Titan+ wears the pink heart, staff their star instead", () => {
		const plus = gameRoleBadges({
			adminBadge: NO_GAME_ADMIN_BADGE,
			choices: null,
			contributorLevel: 0,
			plus: true,
			role: "user",
		});
		expect(plus.chatIcons).toEqual({
			contributor: [],
			plus: PLUS_HEART,
			staff: [],
		});
		const admin = gameRoleBadges({
			adminBadge: NO_GAME_ADMIN_BADGE,
			choices: null,
			contributorLevel: 0,
			plus: true,
			role: "admin",
		});
		expect(admin.chatIcons.plus).toEqual([]);
		expect(admin.chatIcons.staff).toEqual(ADMIN_STAR);
	});

	test("a contributor wears the diamond at any level, players nothing", () => {
		for (const contributorLevel of [1, 5]) {
			const { chatIcons } = gameRoleBadges({
				adminBadge: NO_GAME_ADMIN_BADGE,
				choices: { hideContributorLevel: true },
				contributorLevel,
				role: "user",
			});
			expect(chatIcons.contributor).toEqual(CONTRIBUTOR_DIAMOND);
		}
		const player = gameRoleBadges({
			adminBadge: NO_GAME_ADMIN_BADGE,
			choices: null,
			contributorLevel: 0,
			role: "user",
		});
		expect(player.chatIcons).toEqual({ contributor: [], plus: [], staff: [] });
	});

	test("a hidden admin level sends no admin badge, the star stays", () => {
		const { adminBadge, chatIcons } = gameRoleBadges({
			adminBadge: WARDEN,
			choices: { hideAdminLevel: true },
			contributorLevel: 0,
			role: "mod",
		});
		expect(adminBadge).toEqual(NO_GAME_ADMIN_BADGE);
		expect(chatIcons.staff).toEqual(MOD_STAR);
	});

	test("undercover staff show no staff or contributor icon and no admin badge", () => {
		expect(
			gameRoleBadges({
				adminBadge: WARDEN,
				choices: { undercover: true },
				contributorLevel: 3,
				role: "admin",
			})
		).toEqual({
			adminBadge: NO_GAME_ADMIN_BADGE,
			chatIcons: { contributor: [], plus: [], staff: [] },
		});
	});

	test("Role Icons off takes every icon out of chat", () => {
		const { adminBadge, chatIcons } = gameRoleBadges({
			adminBadge: WARDEN,
			choices: { hideRoleIcons: true },
			contributorLevel: 2,
			plus: true,
			role: "mod",
		});
		expect(chatIcons).toEqual({ contributor: [], plus: [], staff: [] });
		expect(adminBadge).toEqual(WARDEN);
	});
});
