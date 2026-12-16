"use client";
import { searchWords } from "@hype/contracts/search-words";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { TrophyIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Highlight } from "@/components/site/highlight";
import { ListSearch } from "@/components/site/list-search";
import { NoMatches, SearchSummary } from "@/components/site/list-search-states";

import { CategoryCard } from "./category-card";
import { setCount, setsIn } from "./hub-search";
import type { SetActions } from "./set-panel";
import type { Hub, HubSet } from "./types";

/** The tabs that list challenge sets. Live sets start on their own. */
export const SET_TABS = [
	"live",
	"completed",
	"expired",
	"leaderboard",
] as const;
export type SetTab = (typeof SET_TABS)[number];
export type TabValue = SetTab | "events" | "faq";
export const TABS: readonly TabValue[] = [...SET_TABS, "events", "faq"];

export interface OpenCategory {
	bucket: SetTab;
	categoryId: string;
}

const BUCKET_EMPTY: Record<Exclude<SetTab, "leaderboard">, string> = {
	completed: "You have not finished a challenge set yet.",
	expired: "None of the sets you played have ended.",
	live: "No challenge sets are live right now.",
};

export const isSetTab = (tab: TabValue): tab is SetTab =>
	tab !== "events" && tab !== "faq";

/**
 * Above the tabs that list challenge sets: the search box, how many sets of
 * the tab match, and the "no match" state instead of the tab. The events and
 * FAQ tabs show as they are.
 */
export function SetTabsSearch({
	hub,
	query,
	tab,
	children,
}: {
	/** The hub already searched (`searchHub`). */
	hub: Hub;
	query: string;
	tab: TabValue;
	children: ReactNode;
}) {
	if (!isSetTab(tab)) {
		return children;
	}
	const searching = searchWords(query).length > 0;
	const count = setCount(hub, tab);
	return (
		<div className="space-y-4">
			<div className="max-w-xl space-y-2">
				<ListSearch
					label="Search challenges"
					placeholder="Search challenge sets by name, group or challenge"
				/>
				<SearchSummary
					clearHref="/challenges"
					count={count}
					noun={["challenge set", "challenge sets"]}
					query={searching ? query : ""}
				/>
			</div>
			{searching && count === 0 ? (
				<NoMatches
					clearHref="/challenges"
					query={query}
					what="challenge sets"
				/>
			) : (
				children
			)}
		</div>
	);
}

export function BucketGrid({
	hub,
	bucket,
	onOpen,
	extra,
	words = [],
}: {
	bucket: SetTab;
	extra?: ReactNode;
	hub: Hub;
	onOpen: (open: OpenCategory) => void;
	/** Searched words to mark in the category names. */
	words?: readonly string[];
}) {
	const categories = hub.categories
		.map((c) => ({ category: c, sets: setsIn(c, bucket) }))
		.filter((c) => c.sets.length > 0);
	if (categories.length === 0 && !extra) {
		return (
			<Empty className="border border-dashed">
				<EmptyHeader>
					<EmptyTitle>Nothing here yet</EmptyTitle>
					<EmptyDescription>
						{bucket === "leaderboard"
							? "No challenge groups found."
							: BUCKET_EMPTY[bucket]}
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}
	return (
		<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{categories.map(({ category, sets }) => (
				<CategoryCard
					category={category}
					count={sets.length}
					expiring={
						bucket !== "leaderboard" &&
						bucket !== "completed" &&
						sets.some((s) => s.expiresAt !== null)
					}
					key={category.id}
					onOpen={() => onOpen({ bucket, categoryId: category.id })}
					words={words}
				/>
			))}
			{extra}
		</div>
	);
}

export function LeaderboardSetPanel({
	set,
	onLeaderboard,
	words = [],
}: {
	onLeaderboard: SetActions["onLeaderboard"];
	set: HubSet;
	words?: readonly string[];
}) {
	const unlocked = set.challenges.filter((c) => !c.locked);
	return (
		<div className="rounded-lg border bg-card p-4">
			<p className="font-semibold text-sm">
				<Highlight text={set.name} words={words} />
			</p>
			{set.description ? (
				<p className="text-muted-foreground text-xs">{set.description}</p>
			) : null}
			<div className="mt-3 grid gap-2 sm:grid-cols-2">
				<button
					className="rounded-md border bg-muted/40 p-3 text-left hover:bg-muted"
					onClick={() => onLeaderboard("set", set.id)}
					type="button"
				>
					<p className="flex items-center gap-1.5 font-medium text-sm">
						<TrophyIcon className="size-3.5" /> Whole set
					</p>
					<p className="text-muted-foreground text-xs">
						Completion across all {set.challenges.length} challenges
					</p>
				</button>
				{unlocked.map((c) => (
					<button
						className="rounded-md border p-3 text-left hover:bg-muted"
						key={c.id}
						onClick={() => onLeaderboard("challenge", c.id)}
						type="button"
					>
						<p className="font-medium text-sm">
							<Highlight text={c.name ?? ""} words={words} />
						</p>
						{c.description ? (
							<p className="line-clamp-2 whitespace-pre-line text-muted-foreground text-xs">
								{c.description}
							</p>
						) : null}
					</button>
				))}
			</div>
		</div>
	);
}

export function ActionCard({
	icon,
	label,
	onClick,
}: {
	icon: ReactNode;
	label: string;
	onClick: () => void;
}) {
	return (
		<button
			className="flex h-56 w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
			onClick={onClick}
			type="button"
		>
			{icon}
			<span className="font-medium text-sm">{label}</span>
		</button>
	);
}
