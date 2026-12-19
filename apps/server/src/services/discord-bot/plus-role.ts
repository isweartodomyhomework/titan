// The Titan+ page's Discord row (titantf/titan#964): is Discord linked, and
// has the bot given the Titan+ role? Read from the link itself and the bot's
// last report on that member, never assumed (./plus-role-state.ts).
import { linkedProvidersEnabled } from "@hype/auth";
import {
	AccountModel,
	DiscordRoleStateModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";

import { ENV } from "../../env.server";
import { isPlusActive } from "../core/badges";
import { parseRoleRules } from "./community-settings";
import {
	type PlusRoleRow,
	type PlusRoleState,
	plusRoleState,
} from "./plus-role-state";

const roleSetting = parseRoleRules(ENV.DISCORD_ROLE_RULES);
/** A Titan+ role rule is set (DISCORD_ROLE_RULES plus=<role id>). */
const plusRule =
	"value" in roleSetting ? (roleSetting.value?.plus.length ?? 0) > 0 : false;

export interface PlusDiscord {
	/** Discord linking is set up on this server (OAuth keys present). */
	linkEnabled: boolean;
	/** The linked Discord account; the username is null on old links. */
	linked: { username: string | null } | null;
	plusActive: boolean;
	/** Null while unlinked or without active Titan+. */
	role: PlusRoleState | null;
}

/** GET /api/commerce/plus/discord for one signed-in user. */
export async function plusDiscord(
	userId: string | mongoose.Types.ObjectId,
	now = new Date()
): Promise<PlusDiscord> {
	const [link, profile] = await Promise.all([
		AccountModel.findOne({ providerId: "discord", userId })
			.select({ accountId: 1, username: 1 })
			.lean<{ accountId: string; username?: string | null }>(),
		ProfileModel.findOne({ userId })
			.select({ plusUntil: 1 })
			.lean<{ plusUntil?: Date | null }>(),
	]);
	const plusActive = isPlusActive(profile?.plusUntil, now);
	const row = link
		? await DiscordRoleStateModel.findOne({ discordId: link.accountId })
				.select({ held: 1, nextAt: 1, outcome: 1 })
				.lean<PlusRoleRow>()
		: null;
	return {
		linkEnabled: linkedProvidersEnabled(ENV).discord,
		linked: link ? { username: link.username ?? null } : null,
		plusActive,
		role: link ? plusRoleState({ now, plusActive, plusRule, row }) : null,
	};
}
