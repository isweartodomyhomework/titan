// Side contracts come from the player's own guild (titantf/titan#980): a
// player in a guild sees "[TAG] Guild name" where the seed says "Titan Guild";
// a player in no guild keeps "Titan Guild". Read live, so joining, leaving or
// switching guild changes it at once. Other authors are left alone.
import type { GuildTagRef } from "@hype/contracts/guilds";

import { guildTagOfUser } from "../../guilds/tags";
import { SIDE_CONTRACT_AUTHOR } from "./side-contracts-data";

/** Fits the plugin's 64-byte author buffer with room for UTF-8. */
const MAX_CHARS = 40;

export function guildAuthor(
	author: string,
	guild: GuildTagRef | null | undefined
): string {
	if (author !== SIDE_CONTRACT_AUTHOR || !guild?.tag) {
		return author;
	}
	const label = `[${guild.tag}] ${guild.name}`.trim();
	return [...label].slice(0, MAX_CHARS).join("");
}

/** guildAuthor for one player, looking their guild up only when it matters. */
export async function authorFor(
	author: string,
	userId: Parameters<typeof guildTagOfUser>[0] | null | undefined
): Promise<string> {
	if (author !== SIDE_CONTRACT_AUTHOR || !userId) {
		return author;
	}
	return guildAuthor(author, await guildTagOfUser(userId));
}
