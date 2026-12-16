"use client";

import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@hype/ui/components/sheet";
import * as React from "react";

/**
 * Phone-width sidebar drawer. Loaded on demand by `Sidebar` (React.lazy) the
 * first time it opens, then kept mounted (`keepMounted`): later opens only
 * toggle visibility instead of rebuilding the whole nav tree.
 *
 * It comes up from the bottom, at most half the screen, and scrolls inside,
 * like every drawer on a phone (Jia Wei, 12 Dec 2026: no drawer is ever
 * page-tall). `side` only sets which edge the sidebar keeps on wider screens.
 */
export default function SidebarMobileSheet({
	children,
	dir,
	open,
	onOpenChange,
	width,
}: {
	children: React.ReactNode;
	dir?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	side: "left" | "right";
	width: string;
}) {
	const popupRef = React.useRef<HTMLDivElement>(null);
	return (
		<Sheet onOpenChange={onOpenChange} open={open}>
			<SheetContent
				className="bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden"
				data-mobile="true"
				data-sidebar="sidebar"
				data-slot="sidebar"
				dir={dir}
				// Focus the drawer itself (tabIndex -1; Tab then reaches the first
				// link). Base UI's default initial focus scans every tabbable
				// element with getComputedStyle: ~130 ms of a 4x-CPU open on the
				// ~60-link nav (webperf-mobile-sidebar-inp).
				initialFocus={popupRef}
				keepMounted
				ref={popupRef}
				side="bottom"
				style={{ "--sidebar-width": width } as React.CSSProperties}
			>
				<SheetHeader className="sr-only">
					<SheetTitle>Sidebar</SheetTitle>
					<SheetDescription>Displays the mobile sidebar.</SheetDescription>
				</SheetHeader>
				<div className="flex w-full flex-col">{children}</div>
			</SheetContent>
		</Sheet>
	);
}
