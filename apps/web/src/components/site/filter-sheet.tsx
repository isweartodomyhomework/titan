"use client";

import { Button } from "@hype/ui/components/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@hype/ui/components/sheet";
import type { ReactNode } from "react";

/**
 * The filters of a list in a sheet from the bottom of a phone, at most half
 * the screen: the title and the two buttons stay put and the filters scroll
 * between them. Every change is applied at once (the list's own URL state),
 * so the sheet only closes; `showLabel` says how much matches now.
 */
export function FilterSheet({
	open,
	onOpenChange,
	children,
	canClear,
	onClear,
	showLabel,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** The same filter controls the page shows in place on a computer. */
	children: ReactNode;
	canClear: boolean;
	onClear: () => void;
	/** The close button, e.g. "Show 12 items". */
	showLabel: string;
}) {
	return (
		<Sheet onOpenChange={onOpenChange} open={open}>
			<SheetContent side="bottom">
				<SheetHeader>
					<SheetTitle>Filters</SheetTitle>
					<SheetDescription>Every change is applied at once.</SheetDescription>
				</SheetHeader>
				<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
					{children}
				</div>
				<SheetFooter className="flex-row">
					<Button
						className="flex-1"
						disabled={!canClear}
						onClick={onClear}
						variant="outline"
					>
						Clear filters
					</Button>
					<Button className="flex-1" onClick={() => onOpenChange(false)}>
						{showLabel}
					</Button>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
