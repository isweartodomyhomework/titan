// The guild labels (name, tag, colour) shown on posts written on a guild
// page, loaded once for a page of posts.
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
