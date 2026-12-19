"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { Switch } from "@hype/ui/components/switch";
import { XIcon } from "lucide-react";
import { useId, useState } from "react";

import { ITEM_QUALITIES } from "@/lib/items";

import type { BoardFilters, ItemRef } from "./board-query";
import { ItemSearch } from "./item-search";
import type { TradePostSort } from "./types";

const ANY_QUALITY = "any";
const SORTS: Record<TradePostSort, string> = {
	bumped: "Recently bumped",
	newest: "Newest",
};
const SORT_OPTIONS = Object.entries(SORTS).map(([value, label]) => ({
	label,
	value,
}));
const QUALITY_OPTIONS = [
	{ label: "Any quality", value: ANY_QUALITY },
	...ITEM_QUALITIES.map((quality) => ({ label: quality, value: quality })),
];

/** A filter that holds one catalogue item: a button that opens the search, or the picked item with a clear button. */
function ItemFilter({
	label,
	value,
	onChange,
}: {
	label: string;
	value: ItemRef | null;
	onChange: (value: ItemRef | null) => void;
}) {
	const [open, setOpen] = useState(false);
	if (value) {
		return (
			<span className="inline-flex h-8 max-w-full items-center gap-1 rounded-lg bg-brand/15 pr-1 pl-2.5 text-sm">
				<span className="text-muted-foreground">{label}:</span>
				<span className="truncate font-medium">{value.label}</span>
				<Button
					aria-label={`Remove the filter ${label}: ${value.label}`}
					onClick={() => onChange(null)}
					size="icon-xs"
					type="button"
					variant="ghost"
				>
					<XIcon />
				</Button>
			</span>
		);
	}
	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger
				render={<Button size="sm" type="button" variant="secondary" />}
			>
				{label} an item
			</PopoverTrigger>
			<PopoverContent align="start" className="w-72">
				<ItemSearch
					label={`${label} this item`}
					onPick={(item) => {
						onChange({
							id: item.id,
							label: `${item.quality} ${plainText(item.name)}`,
						});
						setOpen(false);
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}

/**
 * The board's filters: item name, the item a post has or wants, quality,
 * "posts I can fulfil" (signed in) and the sort order.
 */
export function BoardFilterBar({
	filters,
	onChange,
	signedIn,
}: {
	filters: BoardFilters;
	onChange: (next: BoardFilters) => void;
	signedIn: boolean;
}) {
	const id = useId();
	const set = (patch: Partial<BoardFilters>) =>
		onChange({ ...filters, ...patch });
	return (
		<section
			aria-label="Filters"
			className="space-y-3 rounded-xl bg-card p-3 sm:p-4"
		>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
				<div className="min-w-0 flex-1 space-y-1.5">
					<Label htmlFor={`${id}-q`}>Search by item name</Label>
					<Input
						autoComplete="off"
						id={`${id}-q`}
						onChange={(e) => set({ q: e.target.value })}
						placeholder="An item someone has or wants"
						type="search"
						value={filters.q}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor={`${id}-quality`}>Quality</Label>
					<OptionSelect
						className="w-full sm:w-40"
						id={`${id}-quality`}
						onValueChange={(v) => set({ quality: v === ANY_QUALITY ? "" : v })}
						options={QUALITY_OPTIONS}
						value={filters.quality || ANY_QUALITY}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor={`${id}-sort`}>Sort</Label>
					<OptionSelect
						className="w-full sm:w-44"
						id={`${id}-sort`}
						onValueChange={(v) => set({ sort: v as TradePostSort })}
						options={SORT_OPTIONS}
						placeholder="Sort"
						value={filters.sort}
					/>
				</div>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				<ItemFilter
					label="Has"
					onChange={(has) => set({ has })}
					value={filters.has}
				/>
				<ItemFilter
					label="Wants"
					onChange={(wants) => set({ wants })}
					value={filters.wants}
				/>
				{filters.item ? (
					<ItemFilter
						label="With"
						onChange={(item) => set({ item })}
						value={filters.item}
					/>
				) : null}
				{filters.user ? (
					<ItemFilter
						label="Posted by"
						onChange={(user) => set({ user })}
						value={filters.user}
					/>
				) : null}
				{signedIn ? (
					<span className="flex items-center gap-2 sm:ml-auto">
						<Switch
							checked={filters.fulfil}
							id={`${id}-fulfil`}
							onCheckedChange={(fulfil) => set({ fulfil })}
						/>
						<Label htmlFor={`${id}-fulfil`}>Posts I can fulfil</Label>
					</span>
				) : null}
			</div>
		</section>
	);
}
