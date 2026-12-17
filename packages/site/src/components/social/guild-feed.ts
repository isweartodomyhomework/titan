"use client";

// Guild posts in the home feed (issue #741): the viewer's guild, the post
// fields the guild adds, and the tab the feed remembers for Back.
import { switchesFrom } from "@hype/contracts/feature-switches";
import type { PostGuild } from "@hype/contracts/guild-social";
import type { MyGuilds } from "@hype/contracts/guilds";
import type { GuildRank } from "@hype/contracts/guilds-limits";
import { useQuery } from "@tanstack/react-query";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import type { FeedPost } from "./types";

/** A feed post with its guild and, in your own guild, your rights there. */
export type GuildFeedPost = FeedPost & {
	canPin?: boolean;
	canRemove?: boolean;
	guild?: PostGuild | null;
};

/** The guild a feed post was written on, if any. */
export const guildOf = (post: FeedPost): PostGuild | null =>
	(post as GuildFeedPost).guild ?? null;

export interface ViewerGuild {
	color: string;
	name: string;
	rank: GuildRank;
	tag: string;
}

/**
 * Guilds are on and the viewer is signed in: their guild, or null without
 * one. `undefined` while unknown, signed out or with guilds held off.
 * Shares its answers with the site's own reads (same query keys).
 */
export function useViewerGuild(): ViewerGuild | null | undefined {
	const signedIn = Boolean(useMe().data);
	const switches = useQuery({
		enabled: signedIn,
		queryFn: () => switchesFrom((path) => api.get<unknown>(path)),
		queryKey: ["core", "flags", "switches"],
		staleTime: 30_000,
	});
	const on = signedIn && switches.data?.guilds === true;
	const mine = useQuery({
		enabled: on,
		queryFn: () => api.get<MyGuilds>("/api/guilds/me"),
		queryKey: ["guilds", "me"],
		staleTime: 60_000,
	});
	if (!(on && mine.data)) {
		return undefined;
	}
	const { membership } = mine.data;
	if (!membership) {
		return null;
	}
	const { color, name, tag } = membership.guild;
	return { color, name, rank: membership.rank, tag };
}

/*
 * The tab last picked on the home feed, so Back from a guild page or a post
 * opens the same one. Kept for the visit (a reload starts at Everything).
 */
let lastScope: string | null = null;

export const rememberedScope = (): string | null => lastScope;

export function rememberScope(scope: string): void {
	lastScope = scope;
}
