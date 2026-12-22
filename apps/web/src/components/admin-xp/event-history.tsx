"use client";

import {
	ADMIN_XP_SOURCE_NAMES,
	type AdminXpEventRow,
} from "@hype/contracts/admin-xp";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { cn } from "@hype/ui/lib/utils";
import { HistoryIcon } from "lucide-react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";
import { Num } from "@/components/core/num";
import {
	InfiniteEnd,
	type InfiniteState,
} from "@/components/site/infinite-list";

/** "+15 XP", "-15 XP": a take-back row is negative. */
function XpAmount({ row }: { row: AdminXpEventRow }) {
	return (
		<span
			className={cn(
				"font-medium tabular-nums",
				row.xp < 0 && "text-destructive",
				row.revoked && "text-muted-foreground line-through"
			)}
		>
			{row.xp > 0 ? "+" : ""}
			<Num value={row.xp} />
		</span>
	);
}

/**
 * Every grant and take-back, newest first, loading more as the end nears. A
 * grant that was later taken back (an overturned ban, a reopened report) is marked and
 * struck through; the take-back is its own row with negative XP.
 */
export function EventHistory({
	events,
	query,
}: {
	events: AdminXpEventRow[];
	query: InfiniteState;
}) {
	if (events.length === 0) {
		return (
			<EmptyState
				hint="No XP has been granted or taken back for this staff member."
				icon={HistoryIcon}
				title="No events yet"
			/>
		);
	}
	return (
		<Panel flush>
			<PanelTitle
				className="px-4 pt-4 pb-2 md:px-5"
				hint="Newest first. Struck-through grants were taken back."
				title="History"
			/>
			<div className="overflow-x-auto">
				<Table aria-label="Team XP history">
					<TableHeader>
						<TableRow>
							<TableHead className="w-40 pl-4 md:pl-5">When</TableHead>
							<TableHead>What</TableHead>
							<TableHead className="hidden md:table-cell">Where</TableHead>
							<TableHead className="w-24 pr-4 text-right md:pr-5">XP</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{events.map((e) => (
							<TableRow
								className={cn(e.revoked && "bg-destructive/[0.04]")}
								key={e.id}
							>
								<TableCell className="pl-4 align-top md:pl-5">
									<StaffTime date={e.createdAt} />
								</TableCell>
								<TableCell className="min-w-56 whitespace-normal align-top">
									<p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
										{ADMIN_XP_SOURCE_NAMES[e.source] ?? e.source}
										{e.revoked ? (
											<StatusPill tone="bad">Taken back</StatusPill>
										) : null}
										{e.xp < 0 ? <StatusPill>Take-back</StatusPill> : null}
									</p>
									{e.reason ? (
										<p className="break-words text-muted-foreground text-xs">
											{e.reason}
										</p>
									) : null}
									{e.where ? (
										<p className="text-muted-foreground text-xs md:hidden">
											{e.where}
										</p>
									) : null}
								</TableCell>
								<TableCell className="hidden max-w-48 truncate align-top text-muted-foreground text-xs md:table-cell">
									{e.where}
								</TableCell>
								<TableCell className="pr-4 text-right align-top md:pr-5">
									<XpAmount row={e} />
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
			<InfiniteEnd
				className="px-4 pb-4 md:px-5"
				count={events.length}
				noun="events"
				query={query}
				skeletonClassName="h-12 rounded-md"
			/>
		</Panel>
	);
}
