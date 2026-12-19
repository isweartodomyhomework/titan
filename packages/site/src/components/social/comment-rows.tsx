// The two short forms of a comment row (split from comment-item.tsx for its
// line allowance): still posting, and folded after a report (#201).
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";
import { ReportedNotice } from "@/components/support/reported-fold";

export interface RowParts {
	avatar: ReactNode;
	id: string;
	nested: boolean;
	page: boolean;
	sheet: boolean;
}

/** A comment still posting (optimistic), dimmed. */
export function PendingRow({
	authorLine,
	avatar,
	id,
	message,
	metaText,
	nested,
	page,
	sheet,
}: RowParts & {
	authorLine: ReactNode;
	message: ReactNode;
	metaText: string;
}) {
	return (
		<li
			aria-busy="true"
			className={cn(
				"flex gap-3 py-2 opacity-60",
				page && "px-4 py-3",
				sheet && "px-4",
				nested && "pl-0"
			)}
			data-comment=""
			data-comment-id={id}
		>
			{avatar}
			<div className="min-w-0 flex-1">
				<div
					className={cn(
						"flex min-w-0 items-center gap-1.5 text-muted-foreground",
						metaText
					)}
				>
					{authorLine}
					<span aria-hidden="true">·</span>
					<span>Posting…</span>
				</div>
				{message}
			</div>
		</li>
	);
}

/** A reported comment folded until "Show anyway" (#201). */
export function FoldedRow({
	avatar,
	id,
	nested,
	onShow,
	page,
	reason,
	sheet,
	threaded,
}: RowParts & {
	onShow: () => void;
	reason: Parameters<typeof ReportedNotice>[0]["reason"];
	threaded: boolean;
}) {
	return (
		<li
			className={cn(
				"flex scroll-mt-24 gap-3 py-2",
				page && "px-4 py-3",
				sheet && "px-4",
				nested && "pl-0"
			)}
			data-comment=""
			data-comment-id={id}
			id={`comment-${id}`}
		>
			<div className="flex shrink-0 flex-col items-center">
				{avatar}
				{threaded ? (
					<span
						aria-hidden="true"
						className="mt-1.5 w-0.5 flex-1 rounded-full bg-foreground/15"
					/>
				) : null}
			</div>
			<ReportedNotice
				className="flex-1 self-start"
				onShow={onShow}
				reason={reason}
			/>
		</li>
	);
}
