"use client";

import { FilterSheet as Sheet } from "@/components/site/filter-sheet";
import { countLabel } from "@/lib/format";

import { isFiltered } from "./filters";
import { FilterControls, type FilterControlsProps } from "./market-filters";

/**
 * The market's filters in the shared sheet from the bottom of a phone. A
 * chunk of its own: market-grid.tsx loads it the first time the sheet opens.
 */
export function FilterSheet({
	open,
	onOpenChange,
	controls,
	total,
	onClear,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	controls: FilterControlsProps;
	/** Items that match now; undefined while the answer is on the way. */
	total: number | undefined;
	onClear: () => void;
}) {
	return (
		<Sheet
			canClear={isFiltered(controls.filters)}
			onClear={onClear}
			onOpenChange={onOpenChange}
			open={open}
			showLabel={
				total === undefined ? "Show items" : `Show ${countLabel(total, "item")}`
			}
		>
			<FilterControls {...controls} stack />
		</Sheet>
	);
}
