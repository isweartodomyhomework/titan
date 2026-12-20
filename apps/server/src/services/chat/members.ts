// Who is in a chat channel. A server channel holds the players on that game
// server. Global reaches everyone, so it holds every player on a game server
// plus everyone online on the website (the same "online" as the home page's
// "on the website right now"). Opening a channel reads the list fresh; the
// live stream and the fallback poll share one read per channel for
// CHANNEL_MEMBERS_TTL_MS, so many viewers cost one query.
import { GLOBAL_CHAT_CHANNEL, ProfileModel } from "@hype/db";

import { webOnlineFilter } from "../core/presence";
import { cached } from "../stats/cache";
import { type ChatAuthor, loadAuthors } from "./authors";
import { chatServerDirectory } from "./servers";

/** How long the stream and the poll reuse one member read of a channel. */
export const CHANNEL_MEMBERS_TTL_MS = 5000;

/** Cache key prefix of the shared member reads (tests clear it). */
export const CHANNEL_MEMBERS_CACHE = "chat:members:";

/** SteamID64s of everyone online on the website right now. */
async function webOnlineSteamIds(now: Date): Promise<string[]> {
	const rows = await ProfileModel.find(webOnlineFilter(now))
		.select("steamId")
		.lean<{ steamId: string }[]>();
	return rows.map((r) => r.steamId).filter(Boolean);
}

/** SteamID64s of everyone present in `channel`. */
export async function channelMemberIds(
	channel: string,
	now = new Date()
): Promise<string[]> {
	const global = channel === GLOBAL_CHAT_CHANNEL;
	const [playing, web] = await Promise.all([
		chatServerDirectory().playersIn(global ? null : channel),
		global ? webOnlineSteamIds(now) : Promise.resolve([]),
	]);
	return [...new Set([...playing, ...web])];
}

const byName = (a: ChatAuthor, b: ChatAuthor) =>
	a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
	a.steamId.localeCompare(b.steamId);

/** Everyone present in `channel`, by name. */
export async function channelMembers(channel: string): Promise<ChatAuthor[]> {
	const authors = await loadAuthors(await channelMemberIds(channel));
	return [...authors.values()].sort(byName);
}

/** `channelMembers`, shared by every stream and poll of the channel for a few seconds. */
export const sharedChannelMembers = (channel: string): Promise<ChatAuthor[]> =>
	cached(`${CHANNEL_MEMBERS_CACHE}${channel}`, CHANNEL_MEMBERS_TTL_MS, () =>
		channelMembers(channel)
	);

/** The ids of a member list in a stable form (did it change?). */
export const membersKey = (members: ChatAuthor[]): string =>
	members.map((m) => m.steamId).join(",");
