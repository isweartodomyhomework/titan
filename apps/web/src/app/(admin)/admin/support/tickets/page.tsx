import type {
	AdminTicketList as AdminTicketListData,
	TicketQueue,
} from "@hype/contracts/support-queues";
import {
	TICKET_QUEUE_LABELS,
	TICKET_QUEUES,
} from "@hype/contracts/support-queues";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { openIn, queueParam } from "@/components/support/admin-queues";
import { AdminTicketList } from "@/components/support/admin-ticket-list";
import { PageLinks, pageParam } from "@/components/support/page-links";
import { load } from "@/components/support/server-api";
import { StaffDenied } from "@/components/support/staff-denied";

export const metadata: Metadata = { title: "Support Tickets" };

const TABS = ["open", "closed", "all"] as const;
const PAGE_SIZE = 25;
const PATH = "/admin/support/tickets";

const SEGMENTS = "flex gap-1 rounded-lg bg-muted p-[3px]";
const segment = (active: boolean) =>
	cn(
		"inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm capitalize",
		active ? "bg-background shadow-sm" : "text-muted-foreground"
	);

export default async function AdminTicketsPage({
	searchParams,
}: {
	searchParams: Promise<{
		page?: string;
		q?: string;
		queue?: string;
		status?: string;
	}>;
}) {
	const sp = await searchParams;
	const queue: TicketQueue = queueParam(sp.queue);
	const status = TABS.find((t) => t === sp.status) ?? "open";
	const page = pageParam(sp.page);
	const res = await load<AdminTicketListData>("/api/support/admin/tickets", {
		limit: PAGE_SIZE,
		page,
		q: sp.q || undefined,
		queue,
		status,
	});
	const label = TICKET_QUEUE_LABELS[queue];
	// Support is the default queue, so its links stay as they were.
	const queueQuery = queue === "support" ? undefined : queue;
	return (
		<PageContainer>
			<PageHeader
				description={
					res.ok
						? `${openIn(res.data.queues, queue).toLocaleString("en-US")} open in ${label}`
						: undefined
				}
				title="Support Tickets"
			/>
			{res.ok ? (
				<div className="space-y-3">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div className="flex flex-wrap gap-2">
							<nav aria-label="Queue" className={SEGMENTS}>
								{TICKET_QUEUES.map((key) => (
									<Link
										aria-current={key === queue ? "page" : undefined}
										className={segment(key === queue)}
										href={{
											pathname: PATH,
											query: {
												q: sp.q,
												queue: key === "support" ? undefined : key,
												status,
											},
										}}
										key={key}
									>
										{TICKET_QUEUE_LABELS[key]}
										<span className="text-muted-foreground text-xs tabular-nums">
											{openIn(res.data.queues, key).toLocaleString("en-US")}
										</span>
									</Link>
								))}
							</nav>
							<nav aria-label="Status" className={SEGMENTS}>
								{TABS.map((t) => (
									<Link
										aria-current={t === status ? "page" : undefined}
										className={segment(t === status)}
										href={{
											pathname: PATH,
											query: { q: sp.q, queue: queueQuery, status: t },
										}}
										key={t}
									>
										{t}
									</Link>
								))}
							</nav>
						</div>
						<form action={PATH} className="w-full max-w-xs">
							<input name="status" type="hidden" value={status} />
							{queueQuery ? (
								<input name="queue" type="hidden" value={queueQuery} />
							) : null}
							<Input
								aria-label="Search tickets"
								defaultValue={sp.q}
								name="q"
								placeholder="Search # / subject / category"
								type="search"
							/>
						</form>
					</div>
					{res.data.items.length === 0 ? (
						<p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground text-sm">
							{sp.q
								? `No ${label} ticket matches this search.`
								: `There are no ${status === "all" ? "" : `${status} `}tickets in the ${label} queue.`}
						</p>
					) : (
						<AdminTicketList
							items={res.data.items}
							page={res.data.page}
							pageSize={PAGE_SIZE}
							q={sp.q}
							queue={queue}
							status={status}
							total={res.data.total}
						/>
					)}
					<PageLinks
						page={res.data.page}
						pages={res.data.pages}
						pathname={PATH}
						query={{ q: sp.q, queue: queueQuery, status }}
					/>
				</div>
			) : (
				<StaffDenied status={res.status} />
			)}
		</PageContainer>
	);
}
