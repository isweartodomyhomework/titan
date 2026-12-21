"use client";

import type { GuildActivity } from "@hype/contracts/guild-social";
import type { GuildSummary, MyGuilds } from "@hype/contracts/guilds";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Num } from "@/components/core/num";
import { OpenSection } from "@/components/core/open-section";
import { GuildBanner } from "@/components/guilds-hq/banner/guild-banner";
import { logLine } from "@/components/guilds-hq/hq/log-line";
import { activityFrom } from "@/components/guilds-hq/live/activity-from";
import { guildVars, TagPlate } from "@/components/guilds-hq/parts";
import { RelativeTime } from "@/components/site/relative-time";
import { useMe } from "@/hooks/use-me";
import { useMyGuild } from "@/hooks/use-my-guild";
import { api } from "@/lib/api-client";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";

import {
	WidgetCard,
	WidgetEmpty,
	WidgetLink,
	WidgetLoading,
} from "../widget-card";

/** Log lines the widget shows. */
const ACTIVITY_ROWS = 3;

type Rank = NonNullable<MyGuilds["membership"]>["rank"];

const RANK_LABELS: Record<Rank, string> = {
	member: "Member",
	officer: "Officer",
	owner: "Owner",
};

const guildHref = (tag: string) =>
	`/guilds/${encodeURIComponent(tag)}` as Route;

const LINK = "font-semibold text-brand-text hover:underline";

/**
 * The newest lines of the guild log (GET /api/guilds/:tag/activity?limit=3,
 * `GuildActivity`). The full log reads pages with an infinite query under
 * ["guilds", tag, "activity"]; this plain read sits under that key with
 * "latest" added, so whatever refreshes the log refreshes this too.
 */
function useLatestActivity(tag: string) {
	return useQuery({
		queryFn: () =>
			api.get<GuildActivity>(
				`/api/guilds/${encodeURIComponent(tag)}/activity`,
				{ limit: ACTIVITY_ROWS }
			),
		queryKey: ["guilds", tag, "activity", "latest"],
		retry: false,
		staleTime: 60_000,
	});
}

/** The log lines, drawn as on the guild's own log (logLine), with time ago. */
function Activity({ guild }: { guild: GuildSummary }) {
	const { data, isError, isPending } = useLatestActivity(guild.tag);
	if (isPending) {
		return <WidgetLoading rows={ACTIVITY_ROWS} />;
	}
	const entries = activityFrom(data?.items ?? []).slice(0, ACTIVITY_ROWS);
	if (entries.length === 0) {
		return (
			<WidgetEmpty>
				{isError
					? "Could not load the guild log."
					: "Nothing has happened in the guild yet."}
			</WidgetEmpty>
		);
	}
	return (
		<ol className="space-y-2.5" style={guildVars(guild.color)}>
			{entries.map((entry) => {
				const { icon, text } = logLine(entry);
				return (
					<li className="flex items-start gap-2.5 text-sm" key={entry.id}>
						{icon}
						<p className="min-w-0 flex-1 pt-0.5 leading-snug [overflow-wrap:anywhere]">
							{text}{" "}
							<RelativeTime
								className="text-muted-foreground text-xs"
								date={entry.at}
							/>
						</p>
					</li>
				);
			})}
		</ol>
	);
}

/** Banner, name and tag, your rank, members, place and score. */
function GuildHead({ guild, rank }: { guild: GuildSummary; rank: Rank }) {
	return (
		<Link
			className="-mx-2 mb-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-background/70"
			href={guildHref(guild.tag)}
			style={guildVars(guild.color)}
		>
			<GuildBanner className="h-10 w-7" flag={guild} size="sm" />
			<span className="min-w-0 flex-1">
				<span className="flex min-w-0 items-center gap-2">
					<span className="truncate font-semibold text-sm">{guild.name}</span>
					<TagPlate tag={guild.tag} />
				</span>
				<span className="block truncate text-muted-foreground text-xs">
					{RANK_LABELS[rank]} · {guild.memberCount} of {guild.memberCap} members
				</span>
				<span className="block truncate text-muted-foreground text-xs">
					{guild.position ? `#${guild.position} this season · ` : null}
					<Num suffix=" season score" value={guild.seasonScore} />
				</span>
			</span>
		</Link>
	);
}

/**
 * Guild (#912): your guild (GET /api/guilds/me through useMyGuild, the
 * site's own query) with your rank, its size, leaderboard place and score,
 * then the newest lines of its log. Hidden while the API holds guilds off
 * (OpenSection), like every other link to /guilds.
 */
export function GuildWidget() {
	const me = useMe();
	const mine = useMyGuild();
	const membership = mine.data?.membership ?? null;

	let body: ReactNode;
	if (me.isPending || (me.data && mine.isPending)) {
		body = <WidgetLoading rows={3} />;
	} else if (!me.data) {
		body = (
			<WidgetEmpty>
				<Link className={LINK} href="/login">
					Sign in
				</Link>{" "}
				to see your guild.
			</WidgetEmpty>
		);
	} else if (mine.isError) {
		body = <WidgetEmpty>Could not load your guild.</WidgetEmpty>;
	} else if (membership) {
		body = (
			<>
				<GuildHead guild={membership.guild} rank={membership.rank} />
				<Activity guild={membership.guild} />
			</>
		);
	} else {
		body = (
			<WidgetEmpty>
				You are not in a guild yet.{" "}
				<Link className={LINK} href="/guilds">
					Find a guild
				</Link>
			</WidgetEmpty>
		);
	}

	return (
		<OpenSection href="/guilds">
			<WidgetCard
				action={
					membership ? (
						<WidgetLink href={guildHref(membership.guild.tag)}>Open</WidgetLink>
					) : null
				}
				title={HOME_WIDGET_TITLES.guild}
			>
				{body}
			</WidgetCard>
		</OpenSection>
	);
}
