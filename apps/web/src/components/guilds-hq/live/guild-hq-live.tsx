"use client";

import type { GuildContractWeek } from "@hype/contracts/guild-contracts";
import type { GuildActivity } from "@hype/contracts/guild-social";
import type { GuildDetail } from "@hype/contracts/guilds";
import { Button } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import { useMemo } from "react";
import { GuildActions } from "@/components/guilds/guild-actions";

import type { GuildLinks } from "../guilds-nav";
import { HqView } from "../hq/hq-view";
import { activityFrom } from "./activity-from";
import { GuildContractsLive } from "./guild-contracts-live";
import { GuildPosts, type GuildPostsPage } from "./guild-posts";
import { hqFromDetail } from "./hq-from-detail";

const guildHref = (tag: string) => `/guilds/${encodeURIComponent(tag)}`;

/**
 * /guilds/[tag]: the guild HQ for a real guild. The guild, its owner, its
 * members and the viewer come from the API; members also get the week's
 * picked guild contracts (pick and pin for officers and the owner). The log
 * is what the server recorded, newest lines only. The week's points, rival,
 * trophies and level are absent until the guild weekly system sends them, so
 * the page draws none of them. `nowMs` comes from the server so
 * both renders match.
 */
export function GuildHqLive({
	activity = null,
	boardTotal = null,
	contracts = null,
	detail,
	nowMs,
	posts = null,
}: {
	/** The newest lines of the guild log; null when it was not read. */
	activity?: GuildActivity | null;
	/** Guilds on the board, for "#3 of 24"; null when it was not read. */
	boardTotal?: number | null;
	/** This week's picked contracts; null for a viewer who is not a member. */
	contracts?: GuildContractWeek | null;
	detail: GuildDetail;
	nowMs: number;
	/** The newest guild posts; null when they were not read. */
	posts?: GuildPostsPage | null;
}) {
	const { guild, viewer } = detail;
	const hq = useMemo(
		() =>
			hqFromDetail(
				detail,
				activity ? { activity: activityFrom(activity.items) } : {},
				nowMs,
				boardTotal
			),
		[activity, boardTotal, detail, nowMs]
	);
	const links: GuildLinks = {
		board: "/guilds",
		hq: viewer.guildTag ? guildHref(viewer.guildTag) : null,
		log: `${guildHref(guild.tag)}/activity`,
		manage: `${guildHref(guild.tag)}/manage`,
		// Last week's results of the viewer's own guild (members only).
		results: viewer.guildTag ? `${guildHref(viewer.guildTag)}/results` : null,
	};
	// Members go to the manage page (members, invites, leave); everyone else
	// gets the core's join, sign-in and staff buttons here.
	const header = viewer.rank ? (
		<Button
			nativeButton={false}
			render={<Link href={links.manage as Route} />}
			size="sm"
			variant="secondary"
		>
			Members and settings
		</Button>
	) : (
		<GuildActions detail={detail} />
	);
	const contractsSlot =
		viewer.rank && contracts ? (
			<GuildContractsLive
				members={guild.memberCount}
				nowMs={nowMs}
				tag={guild.tag}
				week={contracts}
			/>
		) : null;
	return (
		<HqView
			contractsSlot={contractsSlot}
			headerActions={header}
			hq={hq}
			links={links}
			postsSlot={posts ? <GuildPosts initial={posts} tag={guild.tag} /> : null}
		/>
	);
}
