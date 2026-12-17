"use client";

import {
	IP_BAN_SOURCE_TEXT,
	type IpBanListResponse,
	type IpBanRow,
	type IpBanStatus,
} from "@hype/contracts/ip-bans";
import { Button } from "@hype/ui/components/button";
import {
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { ShieldBanIcon } from "lucide-react";
import { useState } from "react";

import {
	FilterBar,
	FilterChips,
	SearchField,
} from "@/components/admin/kit/controls";
import { Person } from "@/components/admin/kit/person";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel } from "@/components/admin/kit/surface";
import { toastError } from "@/components/commerce/use-api-error";
import { ReasonDialog } from "@/components/core/reason-dialog";
import { QueryState, SkeletonList } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";

export const IP_BANS_KEY = ["admin", "ip-bans"] as const;

const FILTERS = [
	{ label: "Active", value: "active" },
	{ label: "Ended", value: "ended" },
] as const;

/** IP bans in force, or the ones that ended in the last 30 days. */
export function IpBanList({
	isAdmin,
	viewerId,
}: {
	isAdmin: boolean;
	viewerId: string;
}) {
	const [status, setStatus] = useState<IpBanStatus>("active");
	const [search, setSearch] = useState("");
	// The website searches every IP ban, not only the pages loaded.
	const q = useDebouncedValue(search.trim(), 300);
	const query = useInfiniteQuery({
		getNextPageParam: (last: IpBanListResponse) => last.nextCursor ?? undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<IpBanListResponse>("/api/admin/ip-bans", {
				cursor: pageParam,
				q: q || undefined,
				status,
			}),
		queryKey: [...IP_BANS_KEY, status, q],
	});
	const items = query.data?.pages.flatMap((p) => p.items) ?? [];
	const emptyTitle =
		status === "active" ? "No active IP bans" : "No IP bans ended lately";
	return (
		<div className="space-y-3">
			<FilterBar>
				<SearchField
					label="Search IP bans"
					onChange={setSearch}
					placeholder={
						isAdmin
							? "Start of an address, SteamID, name or reason"
							: "SteamID, name or reason"
					}
					value={search}
				/>
				<FilterChips
					label="IP bans"
					onChange={setStatus}
					options={FILTERS}
					value={status}
				/>
			</FilterBar>
			<QueryState
				empty={
					<EmptyState
						hint={
							status === "active"
								? "Addresses banned by staff or the anti-cheat show up here."
								: "An ended IP ban is deleted after 30 days."
						}
						icon={ShieldBanIcon}
						title={q ? "No IP ban matches" : emptyTitle}
					/>
				}
				error={query.error}
				isEmpty={items.length === 0}
				loading={query.isPending}
				onRetry={query.refetch}
				skeleton={<SkeletonList className="h-28" count={3} />}
			>
				<ul className="grid gap-3">
					{items.map((row) => (
						<li key={row.id}>
							<IpBanCard
								canLift={
									row.active && (isAdmin || row.issuedBy?.id === viewerId)
								}
								row={row}
							/>
						</li>
					))}
				</ul>
			</QueryState>
			{query.hasNextPage ? (
				<div className="flex justify-center">
					<Button
						disabled={query.isFetchingNextPage}
						onClick={() => query.fetchNextPage()}
						size="sm"
						variant="outline"
					>
						Load more
					</Button>
				</div>
			) : null}
		</div>
	);
}

function endText(row: IpBanRow): string {
	if (row.liftedAt) {
		return `Lifted by ${row.liftedBy?.name ?? "staff"} on ${formatDate(row.liftedAt)}`;
	}
	if (!row.active) {
		return row.player ? "Ended with the player's ban" : "Ran out";
	}
	return row.expiresAt ? `Until ${formatDate(row.expiresAt)}` : "Permanent";
}

function IpBanCard({ row, canLift }: { row: IpBanRow; canLift: boolean }) {
	const issuer = row.issuedBy?.name ?? "StAC, the anti-cheat";
	return (
		<Panel className="flex flex-wrap items-start justify-between gap-4">
			<div className="grid min-w-0 gap-3">
				<div className="flex flex-wrap items-center gap-2">
					{row.ip ? (
						<span className="font-mono font-semibold text-sm">{row.ip}</span>
					) : (
						<span className="font-semibold text-sm">Address hidden</span>
					)}
					<StatusPill tone={row.source === "stac" ? "accent" : "neutral"}>
						{IP_BAN_SOURCE_TEXT[row.source]}
					</StatusPill>
					<StatusPill tone={row.active ? "bad" : "neutral"}>
						{endText(row)}
					</StatusPill>
				</div>
				{row.player ? (
					<Person
						avatar={row.player.person?.avatar}
						id={row.player.person?.id}
						name={row.player.person?.name ?? "No account on the website"}
						sub={row.player.steamId}
					/>
				) : (
					<p className="text-muted-foreground text-sm">
						Address only, no account banned
					</p>
				)}
				<p className="text-sm">{row.reason || "No reason given"}</p>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground text-xs">
					<span>
						By {issuer}
						{row.serverName ? ` on ${row.serverName}` : ""}
					</span>
					<RelativeTime date={row.createdAt} withTitle />
				</div>
			</div>
			{canLift ? <LiftButton row={row} /> : null}
		</Panel>
	);
}

function LiftButton({ row }: { row: IpBanRow }) {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	const lift = useMutation({
		mutationFn: (body: { reason: string }) =>
			api.post(`/api/admin/ip-bans/${row.id}/lift`, body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: () => {
			attempt.reset();
			queryClient.invalidateQueries({ queryKey: IP_BANS_KEY });
			toast.success("IP ban lifted. Game servers follow within 5 minutes.");
		},
	});
	return (
		<ReasonDialog
			confirmLabel="Lift IP ban"
			description={
				row.player
					? "The address may join again. The player's account stays banned: lift that ban on their page, which frees the address too."
					: "The address may join again."
			}
			onConfirm={(reason) => lift.mutate({ reason })}
			title="Lift this IP ban?"
			trigger={
				<Button disabled={lift.isPending} size="sm" variant="secondary" />
			}
		>
			Lift
		</ReasonDialog>
	);
}
