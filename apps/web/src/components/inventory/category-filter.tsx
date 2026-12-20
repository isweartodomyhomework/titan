"use client";

import { itemTypeName } from "@hype/contracts/item-type-names";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { FiltersButton } from "@/components/site/filters-button";

/* The phone's filter sheet is a chunk of its own, loaded on first open. */
const FilterSheet = dynamic(
	() => import("@/components/site/filter-sheet").then((m) => m.FilterSheet),
	{ ssr: false }
);

interface CategoryProps {
	/** Every category, "Any" first. */
	categories: readonly string[];
	category: string;
	onChange: (category: string) => void;
}

/** Category filter chips: in place from a tablet up (`className`), and in the phone's sheet. */
export function CategoryChips({
	categories,
	category,
	onChange,
	className,
}: CategoryProps & { className?: string }) {
	return (
		<div className={cn("flex-wrap gap-1.5", className)}>
			{categories.map((c) => (
				<Button
					className={cn(category !== c && "text-muted-foreground")}
					key={c}
					onClick={() => onChange(c)}
					size="xs"
					variant={category === c ? "default" : "outline"}
				>
					{itemTypeName(c)}
				</Button>
			))}
		</div>
	);
}

/** On a phone: the Filters button beside the sort, opening the categories in the shared sheet. */
export function CategorySheetButton(props: CategoryProps) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	const on = props.category !== props.categories[0];
	return (
		<>
			<FiltersButton
				active={on ? 1 : 0}
				className="md:hidden"
				onClick={() => setOpen(true)}
			/>
			{mounted ? (
				<FilterSheet
					canClear={on}
					onClear={() => props.onChange(props.categories[0] ?? "Any")}
					onOpenChange={setOpen}
					open={open}
					showLabel="Show items"
				>
					<CategoryChips className="flex pb-2" {...props} />
				</FilterSheet>
			) : null}
		</>
	);
}
