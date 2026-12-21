"use client";

import { itemTypeName } from "@hype/contracts/item-type-names";
import {
	BottomSheet,
	SheetBody,
	SheetFooter,
} from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@hype/ui/components/select";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { cn } from "@hype/ui/lib/utils";
import { SearchIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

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

/** A filter, with its name above it in the phone drawer. */
function Field({
	children,
	label,
	show,
}: {
	children: ReactNode;
	label: string;
	show: boolean;
}) {
	if (!show) {
		return children;
	}
	return (
		<div className="flex flex-col gap-1.5">
			<span className="font-medium text-muted-foreground text-xs">
				{label}
			</span>
			{children}
		</div>
	);
}

/** Sort, rarity, and type and class when the data has them. */
function PickerFilters<T extends PickerItem>({
	picker,
	labelled = false,
}: {
	picker: ItemPickerState<T>;
	labelled?: boolean;
}) {
	const { facets, query, set } = picker;
	return (
		<>
			<Field label="Sort" show={labelled}>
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
			</Field>
			<Field label="Rarity" show={labelled}>
				<FacetSelect
					anyLabel="All rarities"
					facets={facets.qualities}
					label="Rarity"
					onChange={(quality) => set({ quality })}
					value={query.quality}
				/>
			</Field>
			{facets.types.length > 0 ? (
				<Field label="Type" show={labelled}>
					<FacetSelect
						anyLabel="All types"
						display={itemTypeName}
						facets={facets.types}
						label="Item type"
						onChange={(type) => set({ type })}
						value={query.type}
					/>
				</Field>
			) : null}
			{facets.classes.length > 0 ? (
				<Field label="Class" show={labelled}>
					<FacetSelect
						anyLabel="All classes"
						facets={facets.classes}
						label="Class"
						onChange={(cls) => set({ cls })}
						value={query.cls}
					/>
				</Field>
			) : null}
		</>
	);
}

/** Grid columns for 2, 3 or 4 filters on a wide screen. */
const COLUMNS = ["", "", "grid-cols-2", "grid-cols-3", "grid-cols-4"];

/**
 * Search, then sort and filters (rarity, type and class when the data has
 * them). Popular is the default sort (#1366). On a phone the sort and
 * filters open in a bottom drawer from the Filters button by the search.
 */
export function PickerToolbar<T extends PickerItem>({
	picker,
	className,
}: {
	picker: ItemPickerState<T>;
	className?: string;
}) {
	const { facets, query, set } = picker;
	const phone = useIsMobile();
	const [sheet, setSheet] = useState(false);
	const extra = [facets.types, facets.classes].filter((f) => f.length > 0);
	const active = [query.quality, query.type, query.cls].filter(Boolean).length;
	return (
		<div className={cn("flex flex-col gap-2", className)}>
			<div className="flex gap-2">
				<div className="relative min-w-0 flex-1">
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
				{phone ? (
					<Button
						aria-label={
							active ? `Sort and filters, ${active} on` : "Sort and filters"
						}
						onClick={() => setSheet(true)}
						type="button"
						variant="secondary"
					>
						<SlidersHorizontalIcon aria-hidden="true" />
						Filters
						{active ? (
							<span className="rounded-full bg-primary px-1.5 text-primary-foreground text-xs tabular-nums">
								{active}
							</span>
						) : null}
					</Button>
				) : null}
			</div>
			{phone ? (
				<BottomSheet
					onOpenChange={setSheet}
					open={sheet}
					title="Sort and filters"
				>
					<SheetBody className="flex flex-col gap-3 px-4 pt-1 pb-4">
						<PickerFilters labelled picker={picker} />
					</SheetBody>
					<SheetFooter className="flex gap-2 px-4 pb-4">
						<Button
							className="flex-1"
							disabled={!active}
							onClick={() => set({ cls: "", quality: "", type: "" })}
							type="button"
							variant="secondary"
						>
							Clear filters
						</Button>
						<Button
							className="flex-1"
							onClick={() => setSheet(false)}
							type="button"
						>
							Show {formatNumber(picker.results.length)}
						</Button>
					</SheetFooter>
				</BottomSheet>
			) : (
				<div className={cn("grid gap-2", COLUMNS[2 + extra.length])}>
					<PickerFilters picker={picker} />
				</div>
			)}
		</div>
	);
}
