// The role icon before a player's name in game chat (`profile.chatIcons`,
// #1241) and the admin badge the game shows (`profile.adminBadge`), after the
// player's own choices (#1242). Titles are no longer a chat tag; they float
// over the head (#945).
//
// Chat shows no level of any kind (#1308): staff wear the plain staff star
// (Admin red, Mod blue), never their admin rank's icon, and no contributor
// icon shows in chat. Admin and contributor levels stay on the profile and the
// website (#1164, #1240). Undercover staff wear no icon and send no admin badge.
import { highestRole } from "@hype/auth";
import type { mongoose } from "@hype/db";
import type { ProfileSection } from "@hype/game-contract";

import { logEvent } from "../../../lib/request-log";
import { profileLinksOf } from "../../social/profile-links";
import {
	type GameAdminBadge,
	NO_GAME_ADMIN_BADGE,
} from "../../titles/game-tag";

type ChatIconParts = ProfileSection["chatIcons"]["staff"];

const part = (glyph: string, color: string) => ({ color, glyph });

/** The staff star, in the old chat's role colours. */
const STAFF_ROLE_ICONS = {
	admin: [part("★", "EB2B2B")],
	mod: [part("★", "4169E1")],
} satisfies Record<string, ChatIconParts>;

/** What a player chose to hide (Settings > Privacy > Badges, #1242). */
export interface BadgeChoices {
	hideAdminLevel?: boolean | null;
	hideContributorLevel?: boolean | null;
	undercover?: boolean | null;
}

export interface GameRoleBadges {
	adminBadge: GameAdminBadge;
	chatIcons: ProfileSection["chatIcons"];
}

/**
 * The contributor level of a player: 1 to 5, 1 for a badge from commits
 * alone, 0 when the profile shows no Contributor badge or the accounts could
 * not be read (the profile section still loads).
 */
export async function contributorLevelOf(
	userId: mongoose.Types.ObjectId
): Promise<number> {
	const links = await profileLinksOf(userId).catch((error: unknown) => {
		logEvent("warn", { action: "game.chat_icons_failed" }, error);
		return null;
	});
	const contributor = links?.contributor;
	if (!contributor) {
		return 0;
	}
	return Math.min(5, Math.max(1, contributor.level?.level ?? 1));
}

/** The staff star of a role, [] for players. */
function staffIconOf(role: string | null | undefined): ChatIconParts {
	const rank = highestRole(role);
	if (rank === "admin" || rank === "root") {
		return STAFF_ROLE_ICONS.admin;
	}
	return rank === "mod" ? STAFF_ROLE_ICONS.mod : [];
}

/**
 * The icons and admin badge other players see in game. `contributorLevel` no
 * longer draws anything in chat (#1308); it stays in the input for callers.
 */
export function gameRoleBadges(input: {
	adminBadge: GameAdminBadge;
	choices: BadgeChoices | null | undefined;
	contributorLevel: number;
	role: string | null | undefined;
}): GameRoleBadges {
	const { choices } = input;
	if (choices?.undercover) {
		return {
			adminBadge: NO_GAME_ADMIN_BADGE,
			chatIcons: { contributor: [], staff: [] },
		};
	}
	return {
		adminBadge: choices?.hideAdminLevel
			? NO_GAME_ADMIN_BADGE
			: input.adminBadge,
		chatIcons: { contributor: [], staff: staffIconOf(input.role) },
	};
}
