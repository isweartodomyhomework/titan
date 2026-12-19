// What the Titan+ Discord row says (titantf/titan#964), from the live link and
// role sync data of GET /api/commerce/plus/discord. Pure, so it is tested
// without a page.

/** The bot's view of the member's Titan+ role (server plus-role-state.ts). */
export type PlusRoleState = "absent" | "failed" | "given" | "off" | "pending";

/** GET /api/commerce/plus/discord. */
export interface PlusDiscord {
	/** Discord linking is set up on this server. */
	linkEnabled: boolean;
	linked: { username: string | null } | null;
	plusActive: boolean;
	/** Null while unlinked or without active Titan+. */
	role: PlusRoleState | null;
}

/** The buttons the row offers. */
export type DiscordAction = "check" | "join" | "link" | "sign-in";

export interface DiscordLine {
	actions: DiscordAction[];
	/** The role is given: shown with a tick. */
	done: boolean;
	/** "Linked as …", or null before a link. */
	name: string | null;
	text: string;
}

const ROLE_TEXT: Record<PlusRoleState, string> = {
	absent:
		"Role pending: join the community Discord server and the bot gives it.",
	failed:
		"Role pending: Discord refused the change. The bot tries again within the hour.",
	given: "Titan+ role given.",
	off: "The Titan+ role is not handed out on Discord right now.",
	pending: "Role pending: the bot gives it within a few minutes.",
};

const ROLE_ACTIONS: Record<PlusRoleState, DiscordAction[]> = {
	absent: ["join", "check"],
	failed: ["check"],
	given: [],
	off: [],
	pending: ["check"],
};

/**
 * The row for a visitor (`signedIn` false), or a signed-in player once their
 * data is in (`view`). Null when there is nothing true to say yet (loading)
 * or Discord linking is off and nothing is linked.
 */
export function plusDiscordLine(
	signedIn: boolean,
	view: PlusDiscord | null
): DiscordLine | null {
	if (!signedIn) {
		return {
			actions: ["sign-in"],
			done: false,
			name: null,
			text: "Sign in and link Discord to get the Titan+ role.",
		};
	}
	if (!view) {
		return null;
	}
	if (!view.linked) {
		return view.linkEnabled
			? {
					actions: ["link"],
					done: false,
					name: null,
					text: "Link Discord to get the Titan+ role on the community server.",
				}
			: null;
	}
	const name = view.linked.username
		? `Linked as ${view.linked.username}`
		: "Discord linked";
	if (!(view.plusActive && view.role)) {
		return {
			actions: [],
			done: false,
			name,
			text: "Get Titan+ to receive the role.",
		};
	}
	return {
		actions: ROLE_ACTIONS[view.role],
		done: view.role === "given",
		name,
		text: ROLE_TEXT[view.role],
	};
}
