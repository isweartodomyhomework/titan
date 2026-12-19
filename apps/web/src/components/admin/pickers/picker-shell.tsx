"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import type { ReactNode } from "react";

/**
 * Where a staff picker opens: a dialog on a computer, a bottom sheet on a
 * phone (half the screen at most, its list scrolls inside).
 */
export function PickerShell({
	open,
	onOpenChange,
	title,
	description,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: ReactNode;
	children: ReactNode;
}) {
	const phone = useIsMobile();
	if (phone) {
		return (
			<BottomSheet onOpenChange={onOpenChange} open={open} title={title}>
				<SheetBody className="space-y-3 px-4 pt-1 pb-4">
					{description ? (
						<p className="text-muted-foreground text-sm">{description}</p>
					) : null}
					{children}
				</SheetBody>
			</BottomSheet>
		);
	}
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					{description ? (
						<DialogDescription>{description}</DialogDescription>
					) : null}
				</DialogHeader>
				{children}
			</DialogContent>
		</Dialog>
	);
}
