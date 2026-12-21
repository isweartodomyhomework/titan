// The guild labels (name, tag, colour) shown on posts written on a guild
// page, loaded once for a page of posts, and a post's own guild flags.
import type { PostGuild } from "@hype/contracts/guild-social";
import { GuildModel, type mongoose } from "@hype/db";

export type GuildLabel = Pick<PostGuild, "color" | "name" | "tag">;

/** Guild labels of a page of posts, keyed by guild id. */
export async function loadPostGuilds(
	posts: { guildId?: mongoose.Types.ObjectId | null }[]
): Promise<Map<string, GuildLabel>> {
	const ids = new Set(posts.flatMap((p) => p.guildId ?? []).map(String));
	const guilds =
		ids.size > 0
			? await GuildModel.find(
					{ _id: { $in: [...ids] } },
					"color name tag"
				).lean<(GuildLabel & { _id: mongoose.Types.ObjectId })[]>()
			: [];
	return new Map(
		guilds.map(({ _id, color, name, tag }) => [
			String(_id),
			{ color, name, tag },
		])
	);
}

/** A post's guild with its flags; null without one or when it is gone. */
export function postGuildOf(
	p: {
		guildId?: mongoose.Types.ObjectId | null;
		guildOnly?: boolean | null;
		guildPinnedAt?: Date | null;
	},
	guilds: Map<string, GuildLabel>
): PostGuild | null {
	const guild = p.guildId ? guilds.get(String(p.guildId)) : undefined;
	return guild
		? { ...guild, only: Boolean(p.guildOnly), pinned: Boolean(p.guildPinnedAt) }
		: null;
}
