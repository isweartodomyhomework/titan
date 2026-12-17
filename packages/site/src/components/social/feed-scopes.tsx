"use client";

// The home feed's tabs and what each shows when it has nothing.
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { NewsEmpty } from "./news/news-group";
import type { FeedScope } from "./news/types";

export interface ScopeTab {
	label: string;
	value: FeedScope;
}

const SCOPES: ScopeTab[] = [
	{ label: "Everything", value: "all" },
	{ label: "Posts only", value: "users" },
];

/** With news bots: what players wrote, or what the bots brought in. */
const NEWS_SCOPES: ScopeTab[] = [
	{ label: "Everything", value: "all" },
	{ label: "Players", value: "users" },
	{ label: "News", value: "news" },
];

/** Signed in only: posts by you and the players you follow (like X). */
const FOLLOWING_SCOPE: ScopeTab = {
	label: "Following",
	value: "following",
};

/** Members of a guild: its posts and big moments (#741). */
const GUILD_SCOPE: ScopeTab = {
	label: "Guild",
	value: "guild",
};

/**
 * The tabs of the feed: Following comes second for signed-in viewers, then
 * Guild for members of one.
 */
export function feedScopes(news: boolean, signedIn: boolean, guild: boolean) {
	const [first, ...rest] = news ? NEWS_SCOPES : SCOPES;
	if (!(first && signedIn)) {
		return news ? NEWS_SCOPES : SCOPES;
	}
	return [first, FOLLOWING_SCOPE, ...(guild ? [GUILD_SCOPE] : []), ...rest];
}

function FeedEmpty({ profile }: { profile: boolean }) {
	return (
		<Empty>
			<EmptyHeader>
				<EmptyTitle>No posts found</EmptyTitle>
				<EmptyDescription>
					{profile
						? "This player has not posted yet."
						: "Be the first to post something."}
				</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}

function FollowingEmpty() {
	return (
		<Empty>
			<EmptyHeader>
				<EmptyTitle>Nothing here yet</EmptyTitle>
				<EmptyDescription>
					Posts by the players you follow show up here. Open a player's profile
					and press Follow, or{" "}
					<Link className="underline" href={"/profiles" as Route}>
						find players
					</Link>
					.
				</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}

function GuildEmpty() {
	return (
		<Empty>
			<EmptyHeader>
				<EmptyTitle>No guild posts yet</EmptyTitle>
				<EmptyDescription>
					Posts by your guild show up here. Write one and pick your guild as who
					can read it.
				</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}

export function emptyFor(scope: FeedScope, profile: boolean): ReactNode {
	if (scope === "news") {
		return <NewsEmpty />;
	}
	if (scope === "guild") {
		return <GuildEmpty />;
	}
	if (scope === "following" && !profile) {
		return <FollowingEmpty />;
	}
	return <FeedEmpty profile={profile} />;
}

/** For a player without a guild, in place of a Guild tab. */
export function FindGuild() {
	return (
		<Link
			className="shrink-0 rounded-full px-3 py-1.5 font-semibold text-brand-text text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
			href={"/guilds/discover" as Route}
		>
			Find a guild
		</Link>
	);
}
