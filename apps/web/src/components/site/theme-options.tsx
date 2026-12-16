"use client";

import {
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "@hype/ui/lib/utils";
import {
	HistoryIcon,
	LightbulbOffIcon,
	type LucideIcon,
	MonitorIcon,
	MoonIcon,
	MoonStarIcon,
	SunIcon,
} from "lucide-react";

import { useMode } from "@/hooks/use-mode";
import type { ModeId } from "@/lib/mode";

/**
 * The menus' themes: the six Appearance modes of Settings (lib/mode.ts),
 * Lights out (pure black) and Navy (dark blue) beside Dark (graphite).
 */
const THEMES = [
	{ icon: SunIcon, id: "light", name: "Light" },
	{ icon: MoonIcon, id: "dark", name: "Dark" },
	{ icon: LightbulbOffIcon, id: "lightsout", name: "Lights out" },
	{ icon: MoonStarIcon, id: "navy", name: "Navy" },
	{ icon: MonitorIcon, id: "system", name: "System" },
	{ icon: HistoryIcon, id: "classic", name: "Classic Titan" },
] as const satisfies readonly { icon: LucideIcon; id: ModeId; name: string }[];

function useThemeOption() {
	const { current, pick } = useMode();
	return { choose: pick, value: current ?? "system" };
}

/** Desktop: the "Theme" submenu of the account and Explore menus. */
export function ThemeSubmenu({
	rowClassName,
	tileClassName,
}: {
	rowClassName: string;
	tileClassName: string;
}) {
	const { choose, value } = useThemeOption();
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger className={rowClassName}>
				<span className={tileClassName}>
					<SunIcon />
				</span>
				Theme
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent className="w-44 p-1.5" sideOffset={6}>
				<DropdownMenuRadioGroup
					onValueChange={(next) => {
						const option = THEMES.find((theme) => theme.id === next);
						if (option) {
							choose(option.id);
						}
					}}
					value={value}
				>
					{THEMES.map((option) => (
						<DropdownMenuRadioItem
							className="gap-2.5 rounded-lg py-1.5 [&_svg]:text-muted-foreground"
							key={option.id}
							value={option.id}
						>
							<option.icon />
							{option.name}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}

/** Phone: the theme as a pill of icon buttons, beside the word "Theme". */
export function ThemePill() {
	const { choose, value } = useThemeOption();
	return (
		<div className="flex rounded-full bg-background/70 p-0.5 dark:bg-background/45">
			{THEMES.map((option) => (
				<button
					aria-label={option.name}
					aria-pressed={value === option.id}
					className={cn(
						"grid h-8 w-9 place-items-center rounded-full text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
						value === option.id && "bg-foreground text-background"
					)}
					key={option.id}
					onClick={() => choose(option.id)}
					type="button"
				>
					<option.icon aria-hidden="true" />
				</button>
			))}
		</div>
	);
}
