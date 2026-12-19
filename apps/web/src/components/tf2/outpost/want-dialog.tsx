"use client";

// The Wants side's picker: any TF2 item from the catalog in the site's
// shared item picker (#937), searched on the server, in a quality or any;
// a price in keys and metal; or offers in the trader's own words.

import {
	MAX_CATALOG_RESULTS,
	QUALITIES,
	QUALITY_NAMES,
	type Quality,
} from "@hype/contracts/tf2-trading";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import { searchCatalog } from "@/lib/tf2/trading";

import { Choice } from "../choice";
import { MAX_ITEM_SEARCH } from "./outpost-address";
import { type CatalogPickerItem, catalogItem } from "./picker-items";
import type { DraftWant } from "./post-draft";
import { tradeError } from "./trade-errors";
import { OUTPOST_KEY } from "./use-trades";
import { OffersWant, PriceWant } from "./want-forms";

const KINDS = [
	{ id: "item", name: "Item" },
	{ id: "currency", name: "Keys and metal" },
	{ id: "offers", name: "Offers" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

const NO_PICKS: readonly string[] = [];

const QUALITY_OPTIONS = [
	{ label: "Any quality", value: "" },
	...QUALITIES.map((id) => ({ label: QUALITY_NAMES[id], value: id })),
];

function KindChoices({
	kind,
	onKind,
}: {
	kind: Kind;
	onKind: (kind: Kind) => void;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
		<div aria-label="Kind" className="flex flex-wrap gap-1.5" role="group">
			{KINDS.map((entry) => (
				<Choice
					className="h-9 px-3 font-medium text-sm"
					key={entry.id}
					on={kind === entry.id}
					onClick={() => onKind(entry.id)}
				>
					{entry.name}
				</Choice>
			))}
		</div>
	);
}

/** What the search found, said under the search box. */
function resultNote(search: string, count: number | undefined): string {
	if (count === undefined || count < MAX_CATALOG_RESULTS) {
		return "";
	}
	return search
		? `Showing the best ${MAX_CATALOG_RESULTS} matches. Type more of the name.`
		: `Showing the first ${MAX_CATALOG_RESULTS} items. Type a name to search every TF2 item.`;
}

function ItemWant({
	open,
	onOpenChange,
	onPick,
	onKind,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onPick: (want: DraftWant) => void;
	onKind: (kind: Kind) => void;
}) {
	const [q, setQ] = useState("");
	const [quality, setQuality] = useState<Quality | "">("");
	const found = useQuery({
		enabled: open,
		queryFn: () =>
			searchCatalog({ limit: MAX_CATALOG_RESULTS, q: q || undefined }),
		queryKey: [...OUTPOST_KEY, "catalog", q],
		staleTime: 5 * 60_000,
	});
	const items = useMemo(
		() => found.data?.map((item) => catalogItem(item, quality)),
		[found.data, quality]
	);
	const note = resultNote(q, found.data?.length);
	return (
		<ItemPickerDialog
			description="Search every TF2 item. Pick the quality first, or keep any quality."
			empty={
				<p className="text-muted-foreground text-sm">No item by that name.</p>
			}
			error={found.error}
			items={items}
			loading={found.isPending}
			onOpenChange={onOpenChange}
			onRetry={() => found.refetch()}
			onSearch={(search) => setQ(search.slice(0, MAX_ITEM_SEARCH))}
			onToggle={(item: CatalogPickerItem) =>
				onPick({ item: item.catalog, kind: "item", quality: quality || null })
			}
			open={open}
			picked={NO_PICKS}
			title="What you want"
			toolbar={
				<div className="space-y-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<KindChoices kind="item" onKind={onKind} />
						<OptionSelect
							aria-label="Quality you want"
							onValueChange={(next) =>
								setQuality(QUALITIES.find((known) => known === next) ?? "")
							}
							options={QUALITY_OPTIONS}
							value={quality}
						/>
					</div>
					{found.error ? (
						<p className="text-destructive text-sm" role="alert">
							{tradeError(found.error, "Couldn't search the items.")}
						</p>
					) : null}
					{note ? (
						<p className="text-muted-foreground text-xs" role="status">
							{note}
						</p>
					) : null}
				</div>
			}
		/>
	);
}

export function WantDialog({
	onOpenChange,
	onPick,
	open,
}: {
	onOpenChange: (open: boolean) => void;
	/** Adds the want and closes the picker. */
	onPick: (want: DraftWant) => void;
	open: boolean;
}) {
	const [kind, setKind] = useState<Kind>("item");
	if (kind === "item") {
		return (
			<ItemWant
				onKind={setKind}
				onOpenChange={onOpenChange}
				onPick={onPick}
				open={open}
			/>
		);
	}
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>What you want</DialogTitle>
				</DialogHeader>
				<KindChoices kind={kind} onKind={setKind} />
				{kind === "currency" ? (
					<PriceWant onPick={onPick} />
				) : (
					<OffersWant onPick={onPick} />
				)}
			</DialogContent>
		</Dialog>
	);
}
