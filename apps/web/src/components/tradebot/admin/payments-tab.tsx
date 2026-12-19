"use client";

import { Badge } from "@hype/ui/components/badge";
import { Checkbox } from "@hype/ui/components/checkbox";
import { Label } from "@hype/ui/components/label";
import { Skeleton } from "@hype/ui/components/skeleton";
import { TableCell, TableRow } from "@hype/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { RelativeTime } from "@/components/site/relative-time";
import { api } from "@/lib/api-client";

import type { AdminKeyPayment, Paged } from "../types";
import { PaymentActions, PlayerCell, RefundState } from "./admin-cells";
import { ADMIN_KEY, paymentsQuery } from "./admin-rules";
import { type AdminColumn, AdminTable } from "./admin-table";
import { NoteDialog } from "./note-dialog";
import { PaymentFilters, usePaymentsView } from "./order-filters";
import { useRefundAction } from "./use-admin-actions";

const COLUMNS: AdminColumn[] = [
	{ label: "Received" },
	{ label: "Player" },
	{ label: "Keys", numeric: true },
	{ label: "Months", numeric: true },
	{ label: "Source" },
	{ label: "Trade offer" },
	{ label: "Refund" },
	{ label: "" },
];

/** Ledger of received keys: search, filters, order and the refund / dispute flag. */
export function PaymentsTab() {
	const { set, view } = usePaymentsView();
	const [page, setPage] = useState(1);
	const { note, refund, refundFor, revoke, setNote, setRefundFor, setRevoke } =
		useRefundAction();
	const query = paymentsQuery(view, page);

	const payments = useQuery({
		queryFn: () =>
			api.get<
				Paged<AdminKeyPayment> & { totals: { keys: number; payments: number } }
			>("/api/tradebot/admin/payments", query),
		queryKey: [...ADMIN_KEY, "payments", query],
	});
	const filtered = Boolean(query.q || query.refund || query.source);
	const { data } = payments;
	return (
		<div className="space-y-3">
			<PaymentFilters
				onChange={(patch) => {
					set(patch);
					setPage(1);
				}}
				view={view}
			/>
			{data ? (
				<p className="text-muted-foreground text-sm">
					{data.totals.payments} payments ·{" "}
					<strong className="text-foreground">{data.totals.keys}</strong> keys
					received in all (excluding refunded)
				</p>
			) : null}
			{payments.isPending ? (
				<Skeleton className="h-64 w-full" />
			) : (
				<AdminTable
					columns={COLUMNS}
					empty={
						filtered
							? "No payment matches. Try another player, source or flag."
							: "No key payments yet."
					}
					onPage={setPage}
					page={data?.page ?? 1}
					pages={data?.pages ?? 1}
					rows={(data?.items ?? []).map((p) => (
						<TableRow key={p.id}>
							<TableCell className="text-muted-foreground">
								<RelativeTime date={p.receivedAt} />
							</TableCell>
							<TableCell>
								<PlayerCell row={p} />
							</TableCell>
							<TableCell className="text-right">{p.keys}</TableCell>
							<TableCell className="text-right">
								{p.months}
								{p.bonusMonth ? " +1" : ""}
							</TableCell>
							<TableCell>
								<Badge variant="outline">{p.source}</Badge>
							</TableCell>
							<TableCell className="font-mono text-xs">
								{p.tradeOfferId}
							</TableCell>
							<TableCell className="text-xs">
								<RefundState payment={p} />
							</TableCell>
							<TableCell className="text-right">
								<PaymentActions
									onFlag={() => setRefundFor(p)}
									onRevoke={() => {
										setRevoke(true);
										setRefundFor(p);
									}}
									payment={p}
								/>
							</TableCell>
						</TableRow>
					))}
				/>
			)}
			<NoteDialog
				confirmLabel="Flag payment"
				description="Use when keys were returned to the player or the trade was reversed. Removes the payment from the donation ledger (monthly goal, top supporters, billing). This does not move any items."
				destructive
				disabled={refund.isPending}
				note={note}
				noteLabel="Reason"
				onClose={() => setRefundFor(null)}
				onConfirm={() =>
					refundFor &&
					refund.mutate({ id: refundFor.id, note, revokePlus: revoke })
				}
				onNoteChange={setNote}
				open={Boolean(refundFor)}
				title="Flag payment as refunded / disputed"
			>
				<Label className="flex items-center gap-2 font-normal">
					<Checkbox
						checked={revoke}
						onCheckedChange={(v) => setRevoke(Boolean(v))}
					/>
					Also remove the Titan+ time this payment granted
				</Label>
			</NoteDialog>
		</div>
	);
}
