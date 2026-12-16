import type { GuildActivity } from "@hype/contracts/guild-social";
import type { GuildDetail } from "@hype/contracts/guilds";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { GUILD_LOG_PAGE } from "@/components/guilds-hq/live/activity-from";
import { GuildLog } from "@/components/guilds-hq/live/guild-log";
import { apiGetForPage } from "@/lib/api";

/** Same shape the API accepts (2 to 5 letters or digits, any case). */
const TAG_RE = /^[A-Za-z0-9]{2,5}$/;

interface Props {
	params: Promise<{ tag: string }>;
}

const guildPath = (tag: string) =>
	`/api/guilds/${encodeURIComponent(tag.toUpperCase())}`;

/** Request-cached so generateMetadata and the page share one API call. */
const load = cache(async (tag: string) => {
	if (!TAG_RE.test(tag)) {
		notFound();
	}
	return await apiGetForPage<GuildDetail>(guildPath(tag));
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { guild } = await load((await params).tag);
	return {
		robots: { follow: false, index: false },
		title: `Guild log · [${guild.tag}] ${guild.name}`,
	};
}

/**
 * /guilds/[tag]/activity: the whole guild log. Contract lines are for
 * members; the API leaves them out for everyone else.
 */
export default async function GuildLogPage({ params }: Props) {
	const { guild, viewer } = await load((await params).tag);
	const activity = await apiGetForPage<GuildActivity>(
		`${guildPath(guild.tag)}/activity`,
		{ limit: GUILD_LOG_PAGE }
	);
	const href = (tag: string) => `/guilds/${encodeURIComponent(tag)}`;
	const hq = href(guild.tag);
	return (
		<GuildLog
			color={guild.color}
			hqHref={hq}
			initial={activity}
			links={{
				board: "/guilds",
				hq: viewer.guildTag ? href(viewer.guildTag) : null,
				manage: `${hq}/manage`,
				results: viewer.guildTag ? `${href(viewer.guildTag)}/results` : null,
			}}
			mine={viewer.rank !== null}
			name={guild.name}
			tag={guild.tag}
		/>
	);
}
