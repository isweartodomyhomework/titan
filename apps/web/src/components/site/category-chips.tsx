"use client";

import { itemTypeName } from "@hype/contracts/item-type-names";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useState } from "react";

import { chipsFold, shownChips } from "./category-chips-model";

interface CategoryChipsProps {
	/** Every category, "Any" first. */
	categories: readonly string[];
	/** The chosen category; "" when none is (the shop's Favourites). */
	category: string;
	/** Display and spacing of the row, e.g. "hidden md:flex". */
	className?: string;
	/** Fold a long row behind "Show all" (off in the phone filter sheet). */
	fold?: boolean;
	/** A chip before the categories (the shop's Favourites). */
	lead?: ReactNode;
	onChange: (category: string) => void;
}

/**
 * Item category chips, shared by the shop and the inventory: they wrap, and a
 * long row folds to its first chips with "Show all" / "Show less" (#1158).
 */
export function CategoryChips({
	categories,
	category,
	className,
	fold = true,
	lead,
	onChange,
}: CategoryChipsProps) {
	const [open, setOpen] = useState(false);
	const folds = fold && chipsFold(categories.length);
	const shown = folds ? shownChips(categories, category, open) : categories;
	return (
		<div className={cn("flex-wrap gap-1.5", className)}>
			{lead}
			{shown.map((c) => (
				<Button
					aria-pressed={category === c}
					className={cn(category !== c && "text-muted-foreground")}
					key={c}
					onClick={() => onChange(c)}
					size="xs"
					variant={category === c ? "default" : "outline"}
				>
					{itemTypeName(c)}
				</Button>
			))}
			{folds ? (
				<Button
					aria-expanded={open}
					onClick={() => setOpen((on) => !on)}
					size="xs"
					variant="ghost"
				>
					{open ? "Show less" : `Show all ${categories.length}`}
				</Button>
			) : null}
		</div>
	);
}
