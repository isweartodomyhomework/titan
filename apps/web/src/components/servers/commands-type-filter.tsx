"use client";

import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";

import { PhoneFilters } from "@/components/site/phone-filters";

/** "All" and one toggle per command type. */
function TypeToggles({
	categories,
	category,
	onCategory,
}: {
	categories: readonly string[];
	category: string;
	onCategory: (next: string) => void;
}) {
	return (
		<ToggleGroup
			aria-label="Command type"
			className="flex-wrap"
			onValueChange={(value) => onCategory(value[0] ?? "all")}
			size="sm"
			value={[category]}
			variant="outline"
		>
			<ToggleGroupItem value="all">All</ToggleGroupItem>
			{categories.map((c) => (
				<ToggleGroupItem key={c} value={c}>
					{c}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}

/**
 * The command type (`?type=`): the toggles in place on a computer, and on a
 * phone behind a Filters button in the shared sheet from the bottom.
 */
export function CommandsTypeFilter({
	categories,
	category,
	onCategory,
	count,
}: {
	categories: readonly string[];
	/** The chosen type, or "all". */
	category: string;
	onCategory: (next: string) => void;
	/** Commands that match now, for the sheet's close button. */
	count: number;
}) {
	const toggles = (
		<TypeToggles
			categories={categories}
			category={category}
			onCategory={onCategory}
		/>
	);
	return (
		<>
			<PhoneFilters
				active={category === "all" ? 0 : 1}
				onClear={() => onCategory("all")}
				showLabel={count === 1 ? "Show 1 command" : `Show ${count} commands`}
			>
				{toggles}
			</PhoneFilters>
			<div className="hidden md:block">{toggles}</div>
		</>
	);
}
