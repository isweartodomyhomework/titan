// The role icons before a player's name in game chat (`profile.chatIcons`,
// #1241, #1342) and the admin badge the game shows (`profile.adminBadge`),
// after the player's own choices (#1242). Titles are no longer a chat tag; they
// float over the head (#945).
//
// The icons are the site's role marks (@hype/contracts/role-marks), so a role
// looks the same on the site and in game: one staff or Titan+ mark, as the
// site shows one (Admin purple star for admins and the owner, Mod green star,
// else the Titan+ pink heart), then the Contributor teal diamond. Chat shows no
// level of any kind (#1308): admin and contributor levels stay on the profile
// and the website (#1164, #1240). Undercover staff wear no staff or
// contributor icon and send no admin badge; Role Icons off (Settings > Privacy
// > Badges, `hideRoleIcons`) takes every icon out of chat.
import { highestRole } from "@hype/auth";
import {
	ROLE_MARKS,
	type RoleMarkKind,
	roleMarkChatColor,
} from "@hype/contracts/role-marks";
import type { mongoose } from "@hype/db";
import type { ProfileSection } from "@hype/game-contract";

import { logEvent } from "../../../lib/request-log";
import { profileLinksOf } from "../../social/profile-links";
import {
	type GameAdminBadge,
	NO_GAME_ADMIN_BADGE,
} from "../../titles/game-tag";

type ChatIconParts = ProfileSection["chatIcons"]["staff"];

/** One role mark as game chat draws it. */
const markOf = (kind: RoleMarkKind): ChatIconParts => [
	{ color: roleMarkChatColor(kind), glyph: ROLE_MARKS[kind].glyph },
];

const NO_CHAT_ICONS: ProfileSection["chatIcons"] = {
	contributor: [],
	plus: [],
	staff: [],
};

/** What a player chose to hide (Settings > Privacy > Badges, #1242). */
export interface BadgeChoices {
	hideAdminLevel?: boolean | null;
	hideContributorLevel?: boolean | null;
	hideRoleIcons?: boolean | null;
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

/** The staff star of a role, [] for players. The owner wears Admin's. */
function staffIconOf(role: string | null | undefined): ChatIconParts {
	const rank = highestRole(role);
	if (rank === "admin" || rank === "root") {
		return markOf("admin");
	}
	return rank === "mod" ? markOf("mod") : [];
}

/**
 * The icons and admin badge other players see in game. `contributorLevel`
 * only says whether there is a Contributor badge (above 0): chat never shows
 * the level (#1308). `plus` is an active Titan+ subscription; staff show
 * their star instead, as on the site.
 */
export function gameRoleBadges(input: {
	adminBadge: GameAdminBadge;
	choices: BadgeChoices | null | undefined;
	contributorLevel: number;
	plus?: boolean;
	role: string | null | undefined;
}): GameRoleBadges {
	const { choices } = input;
	const adminBadge =
		choices?.undercover || choices?.hideAdminLevel
			? NO_GAME_ADMIN_BADGE
			: input.adminBadge;
	if (choices?.hideRoleIcons) {
		return { adminBadge, chatIcons: NO_CHAT_ICONS };
	}
	if (choices?.undercover) {
		return {
			adminBadge,
			chatIcons: { ...NO_CHAT_ICONS, plus: input.plus ? markOf("plus") : [] },
		};
	}
	const staff = staffIconOf(input.role);
	return {
		adminBadge,
		chatIcons: {
			contributor: input.contributorLevel > 0 ? markOf("contributor") : [],
			plus: staff.length === 0 && input.plus ? markOf("plus") : [],
			staff,
		},
	};
}
