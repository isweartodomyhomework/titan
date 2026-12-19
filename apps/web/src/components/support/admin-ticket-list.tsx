"use client";

// The staff support ticket list with multi-select and bulk actions (#785):
// tick rows or the page, or take every ticket the tab and search match, then
// close, reopen, assign, set priority or status, tag or delete them at once.
import { hasRole } from "@hype/auth/role-rank";
import type { TicketListItem } from "@hype/contracts/support";
import {
	TICKET_BULK_MAX,
	type TicketBulkAction,
	type TicketBulkTarget,
} from "@hype/contracts/support-bulk";
import type {
	TicketGroupId,
	TicketQueue,
} from "@hype/contracts/support-queues";
import {
	CircleCheckIcon,
	FlagIcon,
	ListChecksIcon,
	RotateCcwIcon,
	TagIcon,
	Trash2Icon,
	UserRoundIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
	type BulkAction,
	BulkActionBar,
	SelectAllMatching,
} from "@/components/admin/bulk/bulk-bar";
import { useBulkSelection } from "@/components/admin/bulk/use-bulk-selection";
import { useMe } from "@/hooks/use-me";
import { adminTicketPath } from "./format";
import { TicketBulkDialog } from "./ticket-bulk-dialog";
import { TicketTable } from "./ticket-table";

const ACTIONS: readonly BulkAction<TicketBulkAction>[] = [
	{
		hint: "Tell each player it is closed",
		icon: <CircleCheckIcon />,
		id: "close",
		label: "Close",
	},
	{
		hint: "Back into the open queue",
		icon: <RotateCcwIcon />,
		id: "reopen",
		label: "Reopen",
	},
	{
		hint: "Give them to a staff member",
		icon: <UserRoundIcon />,
		id: "assign",
		label: "Assign",
	},
	{
		hint: "Low, normal, high or urgent",
		icon: <FlagIcon />,
		id: "priority",
		label: "Priority",
	},
	{
		hint: "Needs reply or waiting on player",
		icon: <ListChecksIcon />,
		id: "status",
		label: "Status",
	},
	{
		hint: "Add a tag to each ticket",
		icon: <TagIcon />,
		id: "tag",
		label: "Tag",
	},
];

const DELETE: BulkAction<TicketBulkAction> = {
	destructive: true,
	hint: "Admins only, cannot be undone",
	icon: <Trash2Icon />,
	id: "delete",
	label: "Delete",
};

export function AdminTicketList({
	items,
	total,
	page,
	pageSize,
	group,
	q,
	queue,
	status,
}: {
	items: TicketListItem[];
	/** Tickets the queue, tab and search match, over every page. */
	total: number;
	page: number;
	pageSize: number;
	/** Category group the list is narrowed to. */
	group?: TicketGroupId;
	q?: string;
	queue: TicketQueue;
	status: "open" | "closed" | "all";
}) {
	const router = useRouter();
	const me = useMe();
	const ids = useMemo(() => items.map((t) => String(t.number)), [items]);
	const selection = useBulkSelection(
		ids,
		total,
		`${queue}|${status}|${group ?? ""}|${q ?? ""}|${page}`
	);
	const [action, setAction] = useState<TicketBulkAction | null>(null);
	// Deleting is for admins; the server checks each ticket again.
	const actions = hasRole(me.data?.user.role, "admin")
		? [...ACTIONS, DELETE]
		: ACTIONS;
	const target: TicketBulkTarget = selection.allMatching
		? { filter: { group, q: q || undefined, queue, status } }
		: { numbers: selection.ids.map(Number) };

	return (
		<>
			<SelectAllMatching
				max={TICKET_BULK_MAX}
				noun="ticket"
				pageSize={pageSize}
				selection={selection}
			/>
			<TicketTable
				hrefFor={adminTicketPath}
				items={items}
				selection={selection}
				showOwner
			/>
			<BulkActionBar
				actions={actions}
				noun="ticket"
				onAction={setAction}
				selection={selection}
			/>
			{action ? (
				<TicketBulkDialog
					action={action}
					count={selection.count}
					onClose={() => setAction(null)}
					onDone={() => {
						selection.clear();
						router.refresh();
					}}
					target={target}
				/>
			) : null}
		</>
	);
}
