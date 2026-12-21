import { cn } from "cn";
import type { ReactNode } from "react";

/*
 * The inside of a BottomSheet (bottom-sheet.tsx): the list that scrolls and
 * the pinned footer. Plain markup in a module of its own, so a component that
 * lays itself out for the sheet does not ship the sheet (gestures, dialog).
 */

/**
 * The part of the sheet that scrolls. No divider lines in the sheet: the
 * list fades out at an edge with more to see instead (the shared scroll
 * fade, styles/scroll-fade.css; Shared/design/feed-sheet-spec-1211.md).
 */
export function SheetBody({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"min-h-0 flex-1 overflow-y-auto overscroll-contain",
				className
			)}
			data-sheet-body=""
		>
			{children}
		</div>
	);
}

/** Pinned under the body, on top of the keyboard while it is up. */
export function SheetFooter({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn("sheet-footer shrink-0 bg-popover px-3 pt-1.5", className)}
			data-sheet-footer=""
		>
			{children}
		</div>
	);
}
