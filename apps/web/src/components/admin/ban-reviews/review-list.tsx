"use client";

import {
	BAN_REVIEW_KIND_TEXT,
	BAN_REVIEW_KINDS,
	BAN_REVIEW_SORTS,
	BAN_REVIEW_STATUSES,
	type BanReviewListResponse,
	type BanReviewSort,
	type BanReviewSummary,
} from "@hype/contracts/ban-reviews";
import { useQuery } from "@tanstack/react-query";
import { ScaleIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { useSearchText } from "@/components/admin/content/use-search-text";
import {
	FilterBar,
	FilterChips,
	SearchField,
	SortSelect,
} from "@/components/admin/kit/controls";
import { Person } from "@/components/admin/kit/person";
import { EmptyState, Panel } from "@/components/admin/kit/surface";
import { useUrlFilters } from "@/components/admin/kit/use-url-filters";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/format";

import {
	BAN_REVIEWS_KEY,
	banLength,
	CasePill,
	KindPill,
	MyVotePill,
	VoteProgress,
} from "./review-bits";

const FILTERS = [
	{ label: "Open", value: "open" },
	{ label: "Decided", value: "closed" },
] as const;

const KINDS = [
	{ label: "All kinds", value: "all" },
	...BAN_REVIEW_KINDS.map((value) => ({
		label: BAN_REVIEW_KIND_TEXT[value],
		value,
	})),
];

const SORTS: { label: string; value: BanReviewSort }[] = [
	{ label: "Oldest first", value: "oldest" },
	{ label: "Newest first", value: "newest" },
];

/** Address-bar filters (`?status&kind&q&sort`); defaults stay out of it. */
const DEFAULTS = { kind: "all", q: "", sort: "", status: "open" };

const pick = <T extends string>(value: string, values: readonly T[], or: T) =>
	values.find((v) => v === value) ?? or;

export const reviewHref = (id: string) => `/admin/ban-reviews/${id}` as Route;

/** Open cases (oldest first) or the latest decided ones, for every staff member. */
export function BanReviewList() {
	const [filters, setFilters] = useUrlFilters(DEFAULTS);
	const status = pick(filters.status, BAN_REVIEW_STATUSES, "open");
	const kind = BAN_REVIEW_KINDS.find((k) => k === filters.kind);
	// Open cases wait longest first; decided ones show the latest first.
	const usual: BanReviewSort = status === "open" ? "oldest" : "newest";
	const sort = pick(filters.sort, BAN_REVIEW_SORTS, usual);
	const q = filters.q.trim();
	const [search, setSearch] = useSearchText(q, (next) =>
		setFilters({ q: next })
	);
	const query = useQuery({
		queryFn: () =>
			api.get<BanReviewListResponse>("/api/admin/ban-reviews", {
				kind,
				q: q || undefined,
				sort: sort === usual ? undefined : sort,
				status,
			}),
		queryKey: [...BAN_REVIEWS_KEY, "list", status, kind, q, sort],
	});
	const items = query.data?.items ?? [];
	const filtered = Boolean(q || kind);
	return (
		<div className="space-y-3">
			<FilterBar>
				<SearchField
					label="Search cases"
					onChange={setSearch}
					placeholder="Player, SteamID or ban reason"
					value={search}
				/>
				<FilterChips
					label="Cases"
					onChange={(next) => setFilters({ sort: "", status: next })}
					options={FILTERS}
					value={status}
				/>
				<FilterChips
					label="Kind"
					onChange={(next) => setFilters({ kind: next })}
					options={KINDS}
					value={kind ?? "all"}
				/>
				<SortSelect
					label="Order"
					onChange={(next) => setFilters({ sort: next === usual ? "" : next })}
					options={SORTS}
					value={sort}
				/>
			</FilterBar>
			<QueryState
				empty={
					<EmptyState
						hint={emptyHint(status, filtered)}
						icon={ScaleIcon}
						title={emptyTitle(status, filtered)}
					/>
				}
				error={query.error}
				isEmpty={items.length === 0}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<SkeletonList className="h-28" count={3} />}
			>
				<ul className="grid gap-3">
					{items.map((r) => (
						<li key={r.id}>
							<ReviewRow review={r} />
						</li>
					))}
				</ul>
			</QueryState>
		</div>
	);
}

function emptyHint(status: string, filtered: boolean) {
	if (filtered) {
		return "Try another name, SteamID or kind of case.";
	}
	return status === "open"
		? "Long bans, appeals and unban requests show up here for a staff vote."
		: "Cases appear here once a vote or root decides them.";
}

function emptyTitle(status: string, filtered: boolean) {
	if (filtered) {
		return "No case matches";
	}
	return status === "open" ? "No open cases" : "No decided cases yet";
}

function ReviewRow({ review }: { review: BanReviewSummary }) {
	const open = review.status === "open";
	return (
		<Panel className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem] md:items-start">
			<div className="grid min-w-0 gap-3">
				<div className="flex flex-wrap items-center gap-2">
					<KindPill kind={review.kind} />
					<CasePill review={review} />
					<MyVotePill review={review} />
				</div>
				<Person
					avatar={review.player.avatar}
					id={review.player.id}
					name={review.player.name}
					steamId={review.player.steamId}
					sub={
						review.ban.issuedBy
							? `Banned by ${review.ban.issuedBy.name}`
							: "Ban issuer unknown"
					}
				/>
				<p className="line-clamp-2 text-sm">
					<span className="text-muted-foreground">
						{banLength(review.ban)}:{" "}
					</span>
					{review.ban.reason || "No reason given"}
				</p>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-xs">
					<RelativeTime date={review.createdAt} prefix="Opened" withTitle />
					{open ? (
						<span>Goes to root after {formatDate(review.dueAt)}</span>
					) : (
						<RelativeTime
							date={review.decidedAt ?? review.createdAt}
							prefix="Decided"
							withTitle
						/>
					)}
				</div>
			</div>
			<div className="grid gap-3">
				{open ? (
					<VoteProgress review={review} />
				) : (
					<p className="text-muted-foreground text-sm tabular-nums">
						{review.lift} to lift, {review.uphold} to keep
					</p>
				)}
				<Link
					className="w-fit rounded-md font-medium text-brand-text text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
					href={reviewHref(review.id)}
				>
					{review.canVote ? "Open and vote" : "Open case"}
				</Link>
			</div>
		</Panel>
	);
}
