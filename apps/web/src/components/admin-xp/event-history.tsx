"use client";

import {
	ADMIN_XP_SOURCE_NAMES,
	type AdminXpEventRow,
} from "@hype/contracts/admin-xp";
import { Button } from "@hype/ui/components/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { cn } from "@hype/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, HistoryIcon } from "lucide-react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";
import { Num } from "@/components/core/num";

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

/** Previous and next through the history; the page number is in the URL. */
function HistoryPager({
	hasNext,
	loading,
	onPage,
	page,
}: {
	hasNext: boolean;
	loading: boolean;
	onPage: (page: number) => void;
	page: number;
}) {
	if (page <= 1 && !hasNext) {
		return null;
	}
	return (
		<div className="flex items-center justify-end gap-1 px-3 py-2 text-muted-foreground text-sm">
			<Button
				aria-label="Newer events"
				disabled={page <= 1}
				onClick={() => onPage(page - 1)}
				size="icon-sm"
				variant="secondary"
			>
				<ChevronLeftIcon />
			</Button>
			<span className="px-1 tabular-nums">Page {page}</span>
			<Button
				aria-label="Older events"
				disabled={!hasNext || loading}
				onClick={() => onPage(page + 1)}
				size="icon-sm"
				variant="secondary"
			>
				<ChevronRightIcon />
			</Button>
		</div>
	);
}

/**
 * Every grant and take-back, newest first, one page at a time. A grant that
 * was later taken back (an overturned ban, a reopened report) is marked and
 * struck through; the take-back is its own row with negative XP.
 */
export function EventHistory({
	events,
	hasNext,
	loading,
	onPage,
	page,
}: {
	events: AdminXpEventRow[];
	hasNext: boolean;
	loading: boolean;
	onPage: (page: number) => void;
	page: number;
}) {
	if (events.length === 0 && page <= 1) {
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
				<Table aria-label="Admin XP history">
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
			<HistoryPager
				hasNext={hasNext}
				loading={loading}
				onPage={onPage}
				page={page}
			/>
		</Panel>
	);
}
