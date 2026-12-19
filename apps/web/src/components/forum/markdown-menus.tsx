"use client";

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import type { ReactElement, ReactNode } from "react";

/*
 * The forum hotbar's menus. A chunk of its own: markdown-editor.tsx draws
 * stand-in toolbar buttons and mounts each one, open, on its first press
 * (see core/lazy-menu.tsx).
 */

const HEADER_LEVELS = [1, 2, 3, 4, 5, 6] as const;
const COLORS = ["red", "green", "orange", "blue", "dark", "light"] as const;

/** A hotbar menu: `trigger` is the toolbar button, `children` its icon. */
function ToolMenu({
	trigger,
	icon,
	children,
}: {
	trigger: ReactElement;
	icon: ReactNode;
	children: ReactNode;
}) {
	return (
		<DropdownMenu defaultOpen>
			<DropdownMenuTrigger render={trigger}>{icon}</DropdownMenuTrigger>
			<DropdownMenuContent>{children}</DropdownMenuContent>
		</DropdownMenu>
	);
}

export function HeadersMenu({
	trigger,
	icon,
	onPick,
}: {
	trigger: ReactElement;
	icon: ReactNode;
	onPick: (level: number) => void;
}) {
	return (
		<ToolMenu icon={icon} trigger={trigger}>
			{HEADER_LEVELS.map((n) => (
				<DropdownMenuItem key={n} onClick={() => onPick(n)}>
					Header {n}
				</DropdownMenuItem>
			))}
		</ToolMenu>
	);
}

export function ColorsMenu({
	trigger,
	icon,
	onPick,
}: {
	trigger: ReactElement;
	icon: ReactNode;
	onPick: (color: (typeof COLORS)[number]) => void;
}) {
	return (
		<ToolMenu icon={icon} trigger={trigger}>
			{COLORS.map((c) => (
				<DropdownMenuItem
					className="capitalize"
					key={c}
					onClick={() => onPick(c)}
				>
					{c}
				</DropdownMenuItem>
			))}
		</ToolMenu>
	);
}
