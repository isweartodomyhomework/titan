// Who may read, answer and hear about a guild-only activity post (issue
// #688). The reads of PostModel leave these posts out by themselves; the
// few that opt in (WITH_GUILD_ONLY in @hype/db) ask here first. One rule for
// the post and everything under it (comments, likes, reports, notifications):
// - members the guild has right now read and answer it;
// - site moderators who are not in the guild read and remove it, no more;
// - for everyone else, the author after leaving included, it does not exist.
// Database reads only, so the social services can import it.
import { hasRole } from "@hype/auth";
import { GuildMemberModel, type mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

/** The fields of a post the rule reads. */
export interface GuildPostScope {
	guildId?: ObjectId | null;
	guildOnly?: boolean | null;
}

interface Reader {
	id: string;
	role: string | null | undefined;
}

/** write: read and answer; read: a moderator outside the guild; none: hidden. */
export type GuildPostAccess = "none" | "read" | "write";

const isMember = async (
	guildId: ObjectId | null | undefined,
	userId: string
): Promise<boolean> =>
	Boolean(guildId && (await GuildMemberModel.exists({ guildId, userId })));

export async function guildPostAccess(
	post: GuildPostScope,
	viewer: Reader | null
): Promise<GuildPostAccess> {
	if (!post.guildOnly) {
		return "write";
	}
	if (!viewer) {
		return "none";
	}
	if (await isMember(post.guildId, viewer.id)) {
		return "write";
	}
	return hasRole(viewer.role, "mod") ? "read" : "none";
}

/**
 * The players a post may be announced to: null for a post anyone can read,
 * the members the guild has right now for a guild-only one.
 */
export async function guildPostAudience(
	post: GuildPostScope
): Promise<ObjectId[] | null> {
	if (!post.guildOnly) {
		return null;
	}
	if (!post.guildId) {
		return [];
	}
	const members = await GuildMemberModel.find(
		{ guildId: post.guildId },
		"userId"
	).lean<{ userId: ObjectId }[]>();
	return members.map((m) => m.userId);
}

/** Is `userId` in the audience of `guildPostAudience`? */
export const inAudience = (
	audience: readonly ObjectId[] | null,
	userId: unknown
): boolean =>
	audience === null || audience.some((id) => String(id) === String(userId));
