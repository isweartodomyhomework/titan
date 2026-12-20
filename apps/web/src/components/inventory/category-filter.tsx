"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { CategoryChips } from "@/components/site/category-chips";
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
					<CategoryChips className="flex pb-2" fold={false} {...props} />
				</FilterSheet>
			) : null}
		</>
	);
}
