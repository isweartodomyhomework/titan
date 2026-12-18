"use client";

// A small "Label ▾" menu that picks one of a few values (insights filters,
// reply sort, activity sort).
import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "@hype/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PickMenu<T extends string>({
	title,
	value,
	labels,
	onChange,
	icon,
	className,
	align = "start",
}: {
	/** What is picked ("Sort replies"): the menu's heading and the button's name. */
	title: string;
	value: T;
	labels: Record<T, string>;
	onChange: (next: T) => void;
	icon?: ReactNode;
	className?: string;
	align?: "start" | "end";
}) {
	const options = Object.keys(labels) as T[];
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						aria-label={`${title}: ${labels[value]}`}
						className={cn("gap-1 px-2 text-muted-foreground", className)}
						size="xs"
						variant="ghost"
					/>
				}
			>
				{icon}
				{labels[value]}
				<ChevronDownIcon className="size-3.5" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align} className="w-48 rounded-xl p-1.5">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="px-2.5">{title}</DropdownMenuLabel>
					<DropdownMenuRadioGroup
						onValueChange={(next) => onChange(next as T)}
						value={value}
					>
						{options.map((option) => (
							<DropdownMenuRadioItem closeOnClick key={option} value={option}>
								{labels[option]}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
