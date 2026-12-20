import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits, Num } from "@/components/core/num";
import { RebirthMark } from "@/components/rebirth/rebirth-mark";
import type { ProfileView } from "@/components/social/types";
import { boardHref } from "@/components/stats/board-scope";
import { formatNumberFull } from "@/lib/format";

export const TILE = "rounded-md bg-tint px-3 py-2";

export function Stat({ label, value }: { label: string; value: ReactNode }) {
	return (
		<div className={TILE}>
			<p className="text-muted-foreground text-xs">{label}</p>
			<p className="font-semibold text-lg tabular-nums">{value}</p>
		</div>
	);
}

/**
 * A rank ("#12 of 4,120, in Southeast Asia") that opens the board it is a
 * rank on. Ranks count the players with at least as much XP.
 */
function RankStat({
	href,
	label,
	rank,
	where,
}: {
	href: string | null;
	label: string;
	rank: { rank: number; total: number };
	/** "Southeast Asia", "Germany"; omitted for the overall rank. */
	where?: string;
}) {
	const body = (
		<>
			<p className="text-muted-foreground text-xs">{label}</p>
			<p className="font-semibold text-lg tabular-nums">
				#{formatNumberFull(rank.rank)}{" "}
				<span className="font-normal text-muted-foreground text-xs">
					of <Num value={rank.total} />
				</span>
			</p>
			{where ? <p className="truncate text-xs">in {where}</p> : null}
		</>
	);
	return href ? (
		<Link
			className={`${TILE} block outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring`}
			href={href as Route}
			prefetch={false}
			title={`Open the ${where ?? "Global"} leaderboard`}
		>
			{body}
		</Link>
	) : (
		<div className={TILE}>{body}</div>
	);
}

export function Section({
	children,
	title,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>{title}</CardTitle>
			</CardHeader>
			<CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{children}
			</CardContent>
		</Card>
	);
}

const n = (value: number) => <Num value={value} />;
// Units go inside the JSX: a template string around <Num> printed
// "Level [object Object]" (#807).
const level = (value: number) => <>Level {n(value)}</>;
const sr = (value: number) => <Num suffix=" SR" value={value} />;
const mph = (value: number) => <Num suffix=" MPH" value={value} />;
const BOARDS = "/leaderboards";

interface RecordRow {
	label: string;
	show: (value: number) => ReactNode;
	value: number;
}

/**
 * Event and mode records most players never set: a row only for a record the
 * player has (0 means none), and no section when none is left.
 */
function RecordSection({ rows, title }: { rows: RecordRow[]; title: string }) {
	const held = rows.filter(
		(row) => Number.isFinite(row.value) && row.value > 0
	);
	if (held.length === 0) {
		return null;
	}
	return (
		<Section title={title}>
			{held.map((row) => (
				<Stat key={row.label} label={row.label} value={row.show(row.value)} />
			))}
		</Section>
	);
}

/** profiles.php Statistics tab. */
export function ProfileStats({
	legends,
	profile,
}: {
	/** The Legends section (profile-legends.tsx), after the past events. */
	legends?: ReactNode;
	profile: ProfileView;
}) {
	const { stats, activity, casino, ranking } = profile;
	return (
		<div className="space-y-3">
			<Section title="General">
				<Stat
					label="Level"
					value={
						<span className="inline-flex items-center gap-1.5">
							<RebirthMark count={stats.rebirths} size="md" />
							{n(stats.level)}
						</span>
					}
				/>
				{stats.rebirths ? (
					<Stat label="Lifetime level" value={n(stats.lifetimeLevel)} />
				) : null}
				<Stat label="Experience" value={n(stats.xp)} />
				<Stat
					label="Titan Credits"
					value={
						<span className="inline-flex items-center gap-1.5">
							<CreditsIcon className="size-4.5" />
							<Credits cents={stats.credits} />
						</span>
					}
				/>
				<Stat label="Gems" value={n(stats.gems)} />
				<Stat
					label="Hours played"
					value={
						stats.hoursPlayed === null ? "Not tracked" : n(stats.hoursPlayed)
					}
				/>
				<Stat label="Kills" value={n(stats.kills)} />
				<Stat label="Deaths" value={n(stats.deaths)} />
				<Stat label="KDR" value={stats.kdr.toFixed(3)} />
				<Stat label="Rounds won" value={n(stats.roundsWon)} />
				<Stat label="Robot kills" value={n(stats.robotKills)} />
				<Stat label="Robot assists" value={n(stats.robotAssists)} />
				<Stat label="Robot deaths" value={n(stats.robotDeaths)} />
				<Stat label="Quests completed" value={n(stats.questsCompleted)} />
			</Section>
			<Section title="Ranking">
				<RankStat href={BOARDS} label="Overall" rank={ranking.overall} />
				{ranking.region ? (
					<RankStat
						href={boardHref(BOARDS, { region: ranking.region.id })}
						label="Region"
						rank={ranking.region}
						where={ranking.region.name}
					/>
				) : null}
				{ranking.country ? (
					<RankStat
						href={
							ranking.country.code
								? boardHref(BOARDS, { country: ranking.country.code })
								: null
						}
						label="Country"
						rank={ranking.country}
						where={ranking.country.name || profile.country}
					/>
				) : null}
			</Section>
			<Section title="Activity">
				<Stat label="Activity score" value={n(activity.score)} />
				<Stat label="Posts" value={n(activity.posts)} />
				<Stat label="Comments" value={n(activity.comments)} />
				<Stat label="Likes received" value={n(activity.postLikes)} />
				<Stat label="Posts liked" value={n(activity.postLiked)} />
				<Stat label="Comment likes received" value={n(activity.commentLikes)} />
				<Stat label="Comments liked" value={n(activity.commentLiked)} />
				<Stat label="Subscriptions" value={n(activity.subscribed)} />
			</Section>
			<Section title="Forum">
				<Stat label="Threads" value={n(activity.threads)} />
				<Stat label="Comments" value={n(activity.forumComments)} />
				<Stat
					label="Comment likes received"
					value={n(activity.forumCommentLikes)}
				/>
				<Stat label="Comments liked" value={n(activity.forumCommentLiked)} />
				<Stat label="Threads reacted" value={n(activity.threadsReacted)} />
				<Stat
					label="Reactions received"
					value={n(activity.forumThreadReactions)}
				/>
				<Stat
					label="Threads subscribed"
					value={n(activity.threadsSubscribed)}
				/>
			</Section>
			<Section title="Arcade">
				<Stat label="Coinflip wins" value={n(casino.coinflipWins)} />
				<Stat label="Coinflip losses" value={n(casino.coinflipLosses)} />
				<Stat label="Coinflip win rate" value={`${casino.coinflipWinRate}%`} />
				<Stat label="Jackpot wins" value={n(casino.jackpotWins)} />
				<Stat label="Safes opened" value={n(casino.safesOpened)} />
				<Stat label="Lotteries won" value={n(casino.lotteriesWon)} />
			</Section>
			<RecordSection
				rows={[
					{
						label: "Tour of Destruction",
						show: level,
						value: stats.events.tourOfDestruction,
					},
					{
						label: "Killing Camp",
						show: level,
						value: stats.events.killingCamp,
					},
					{
						label: "Summer Challenge 2017 (damage)",
						show: n,
						value: stats.events.summerChallenge,
					},
				]}
				title="Events"
			/>
			{legends}
			<RecordSection
				rows={[
					{
						label: "Season 2 rating",
						show: sr,
						value: stats.dodgeball.s2.rating,
					},
					{
						label: "Season 2 season high",
						show: sr,
						value: stats.dodgeball.s2.seasonHigh,
					},
					{
						label: "Season 2 top speed",
						show: mph,
						value: stats.dodgeball.s2.topSpeed,
					},
					{
						label: "Season 1 final rating",
						show: sr,
						value: stats.dodgeball.s1.rating,
					},
					{
						label: "Season 1 top speed",
						show: mph,
						value: stats.dodgeball.s1.topSpeed,
					},
				]}
				title="Dodgeball"
			/>
		</div>
	);
}
