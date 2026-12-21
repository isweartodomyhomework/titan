"use client";

// The provider module itself, not the sidebar barrel (see app/(site)/layout.tsx).
import { SidebarProvider } from "@hype/ui/components/sidebar/provider";
import type { ComponentProps } from "react";

import { setRailKeptOpen, useRailKeptOpen } from "@/hooks/use-rail-kept-open";

/**
 * The sidebar provider of the site and of the staff console, with its open
 * state bound to "Keep sidebar open" (use-rail-kept-open.ts): one saved
 * setting for both rails, so Ctrl/Cmd+B and the switch in the account menu
 * keep the rail open or close it to its icons, on the site and in the console
 * alike (#1333). Phones keep the provider's own drawer state.
 * `keptOpen` is the layout's read of the cookie, for the first HTML.
 */
export function RailSidebarProvider({
	keptOpen,
	...props
}: Omit<
	ComponentProps<typeof SidebarProvider>,
	"defaultOpen" | "onOpenChange" | "open"
> & { keptOpen: boolean }) {
	const open = useRailKeptOpen(keptOpen);
	return (
		<SidebarProvider {...props} onOpenChange={setRailKeptOpen} open={open} />
	);
}
