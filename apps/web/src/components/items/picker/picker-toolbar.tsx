"use client";

import { itemTypeName } from "@hype/contracts/item-type-names";
import { Input } from "@hype/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@hype/ui/components/select";
import { cn } from "@hype/ui/lib/utils";
import { SearchIcon, XIcon } from "lucide-react";

import { formatNumber } from "@/lib/format";

import { type Facet, type PickerItem, SORT_LABELS } from "./model";
import type { ItemPickerState } from "./use-item-picker";

const ANY = "any";

function FacetSelect({
	label,
	anyLabel,
	facets,
	value,
	onChange,
	display = (v) => v,
}: {
	/** The name players read for a stored value (item types were renamed). */
	display?: (value: string) => string;
	label: string;
	anyLabel: string;
	facets: Facet[];
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<Select
			onValueChange={(v) => onChange(!v || v === ANY ? "" : String(v))}
			value={value || ANY}
		>
			<SelectTrigger aria-label={label} className="w-full min-w-0">
				<SelectValue>
					{(v: string) => (v === ANY ? anyLabel : display(v))}
				</SelectValue>
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={ANY}>{anyLabel}</SelectItem>
				{facets.map((f) => (
					<SelectItem key={f.value} value={f.value}>
						{display(f.value)}
						<span className="ml-auto pl-3 text-muted-foreground tabular-nums">
							{formatNumber(f.count)}
						</span>
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

/**
 * Search, filters (type, rarity, and class when the data has it) and sort.
 * On a phone the filters sit in one row of equal parts under the search.
 */
export function PickerToolbar<T extends PickerItem>({
	picker,
	className,
}: {
	picker: ItemPickerState<T>;
	className?: string;
}) {
	const { facets, query, set } = picker;
	const withClass = facets.classes.length > 0;
	return (
		<div className={cn("flex flex-col gap-2", className)}>
			<div className="relative">
				<SearchIcon
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					aria-label="Search items"
					className="pr-8 pl-8"
					enterKeyHint="search"
					onChange={(e) => set({ search: e.target.value })}
					onKeyDown={(e) => {
						// It filters as you type; Enter must not send a form the
						// picker sits in (a trade post, a mystery box).
						if (e.key === "Enter") {
							e.preventDefault();
						}
					}}
					placeholder="Search by name or type"
					type="search"
					value={query.search}
				/>
				{query.search ? (
					<button
						aria-label="Clear the search"
						className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-tint hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
						onClick={() => set({ search: "" })}
						type="button"
					>
						<XIcon aria-hidden="true" className="size-4" />
					</button>
				) : null}
			</div>
			<div
				className={cn(
					"grid gap-2",
					withClass ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
				)}
			>
				<FacetSelect
					anyLabel="All types"
					display={itemTypeName}
					facets={facets.types}
					label="Item type"
					onChange={(type) => set({ type })}
					value={query.type}
				/>
				<FacetSelect
					anyLabel="All rarities"
					facets={facets.qualities}
					label="Rarity"
					onChange={(quality) => set({ quality })}
					value={query.quality}
				/>
				{withClass ? (
					<FacetSelect
						anyLabel="All classes"
						facets={facets.classes}
						label="Class"
						onChange={(cls) => set({ cls })}
						value={query.cls}
					/>
				) : null}
				<Select
					onValueChange={(v) =>
						v ? set({ sort: v as typeof query.sort }) : undefined
					}
					value={query.sort}
				>
					<SelectTrigger aria-label="Sort" className="w-full min-w-0">
						<SelectValue>
							{(v: string) =>
								SORT_LABELS[v as keyof typeof SORT_LABELS] ?? "Sort"
							}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{picker.sorts.map((s) => (
							<SelectItem key={s} value={s}>
								{SORT_LABELS[s]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		</div>
	);
}
