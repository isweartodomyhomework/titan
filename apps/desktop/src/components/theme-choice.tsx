import {
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "cn";
import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";

import { useChooseTheme } from "../lib/account-settings";
import { type Theme, useTheme } from "../lib/theme";

const THEMES = [
	{ icon: SunIcon, id: "light", name: "Light" },
	{ icon: MoonIcon, id: "dark", name: "Dark" },
	{ icon: MonitorIcon, id: "system", name: "System" },
] as const satisfies readonly { id: Theme; icon: unknown; name: string }[];

const PILL = "flex shrink-0 rounded-full bg-foreground/[0.06] p-0.5";
const PART =
	"grid h-8 w-9 cursor-pointer place-items-center rounded-full p-0 text-muted-foreground outline-none [&_svg]:size-4";

/** Light, Dark or System as a pill of icon buttons. */
export function ThemePill({
	id,
	labelledBy,
}: {
	id?: string;
	labelledBy: string;
}) {
	const chooseTheme = useChooseTheme();
	const { theme } = useTheme();
	return (
		<fieldset aria-labelledby={labelledBy} className={PILL} id={id}>
			{THEMES.map((option) => (
				<button
					aria-label={option.name}
					aria-pressed={theme === option.id}
					className={cn(
						PART,
						"focus-visible:ring-2 focus-visible:ring-ring",
						theme === option.id && "bg-foreground text-background"
					)}
					key={option.id}
					onClick={() => chooseTheme(option.id)}
					title={option.name}
					type="button"
				>
					<option.icon aria-hidden="true" />
				</button>
			))}
		</fieldset>
	);
}

/** The same pill as rows of a menu, which stays open while you pick. */
export function ThemeMenuPill() {
	const chooseTheme = useChooseTheme();
	const { theme } = useTheme();
	return (
		<DropdownMenuRadioGroup
			aria-label="Theme"
			className={PILL}
			onValueChange={(next) => chooseTheme(next as Theme)}
			value={theme}
		>
			{THEMES.map((option) => (
				<DropdownMenuRadioItem
					aria-label={option.name}
					className={cn(
						PART,
						// The pill marks the pick, so the tick stays away.
						"focus:ring-2 focus:ring-ring [&>[data-slot$=indicator]]:hidden",
						"data-checked:bg-foreground data-checked:text-background data-checked:focus:bg-foreground data-checked:focus:text-background data-checked:focus:**:text-background"
					)}
					closeOnClick={false}
					key={option.id}
					title={option.name}
					value={option.id}
				>
					<option.icon aria-hidden="true" />
				</DropdownMenuRadioItem>
			))}
		</DropdownMenuRadioGroup>
	);
}
