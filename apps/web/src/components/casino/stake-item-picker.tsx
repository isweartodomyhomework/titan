"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Input } from "@hype/ui/components/input";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCwIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { ItemTile } from "@/components/coinflip/bits";
import type { ItemView } from "@/components/coinflip/types";
import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { INVENTORY_KEY } from "@/components/inventory/hooks";
import { QueryError, SkeletonList } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { formatNumberFull } from "@/lib/format";

/**
 * Which game the items are for: a coinflip, or the jackpot (only items with
 * a value). The lottery and giveaways use ./casino-item-picker.tsx.
 */
type StakeFor = "coinflip" | "jackpot";

/** Every picker's list starts with this key. */
export const STAKE_ITEMS_KEY = ["stake-items"] as const;

/** The inventory items a game can take, for `from` (shared with the picker). */
export function useStakeItems(from: StakeFor, enabled = true) {
	return useQuery({
		enabled,
		queryFn: () =>
			api.get<{ items: ItemView[] }>("/api/coinflip/stake-items", {
				for: from,
			}),
		queryKey: [...STAKE_ITEMS_KEY, from],
	});
}

/**
 * Refresh every picker and the inventory after items went into a game or
 * came back from one.
 */
export function useInvalidateStakeItems() {
	const queryClient = useQueryClient();
	return () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: STAKE_ITEMS_KEY }),
			queryClient.invalidateQueries({ queryKey: INVENTORY_KEY }),
		]);
}

/** The picked items and their value, from the ids a picker holds. */
export function pickedItems(items: readonly ItemView[], ids: string[]) {
	const wanted = new Set(ids);
	const picked = items.filter((i) => wanted.has(i.id));
	return { items: picked, total: picked.reduce((s, i) => s + i.price, 0) };
}

/** Tiles shown in the "Selected items" box; the rest is a count (a giveaway can hold thousands). */
const SHOWN_PICKED = 48;

/**
 * Pick items from the caller's inventory for a game (legacy
 * load_inventory_items_for_coinflip / _join_coinflip / _superjackpot modals).
 * Prices come from the server; the client only sends inventory row ids.
 */
export function StakeItemPicker({
	from,
	selected,
	onChange,
	maxItems,
}: {
	from: StakeFor;
	selected: string[];
	onChange: (ids: string[]) => void;
	maxItems?: number;
}) {
	const [search, setSearch] = useState("");
	const [capHit, setCapHit] = useState(false);
	const query = useStakeItems(from);
	const items = query.data?.items ?? [];
	const q = search.trim().toLowerCase();
	const filtered = q
		? items.filter((i) =>
				`${i.quality} ${plainText(i.name)}`.toLowerCase().includes(q)
			)
		: items;
	const chosen = pickedItems(items, selected);
	const picked = new Set(selected);
	const atCap = maxItems !== undefined && selected.length >= maxItems;

	const toggle = (id: string) => {
		if (picked.has(id)) {
			setCapHit(false);
			onChange(selected.filter((x) => x !== id));
		} else if (maxItems === undefined || selected.length < maxItems) {
			onChange([...selected, id]);
		} else {
			setCapHit(true);
		}
	};

	if (query.isPending) {
		return (
			<div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
				<SkeletonList className="size-16" count={16} />
			</div>
		);
	}
	if (query.error && items.length === 0) {
		return (
			<QueryError
				error={query.error}
				onRetry={() => query.refetch()}
				title="Couldn't load your inventory items"
			/>
		);
	}
	if (items.length === 0) {
		return (
			<Empty className="border">
				<EmptyHeader>
					<EmptyTitle>No items in your inventory</EmptyTitle>
					<EmptyDescription>
						Games take items straight from your inventory.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}
	return (
		<div className="space-y-3">
			<PickedBox
				capHit={capHit}
				chosen={chosen}
				maxItems={maxItems}
				onToggle={(item) => toggle(item.id)}
				showLimit={atCap || capHit}
			/>

			<div className="flex items-center gap-2">
				<div className="relative flex-1">
					<SearchIcon className="absolute top-2 left-2 size-4 text-muted-foreground" />
					<Input
						aria-label="Search your inventory"
						className="pl-8"
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search your inventory"
						value={search}
					/>
				</div>
				<Button
					aria-label="Refresh"
					onClick={() => {
						setCapHit(false);
						onChange([]);
						query.refetch();
					}}
					size="icon"
					variant="outline"
				>
					<RefreshCwIcon />
				</Button>
			</div>

			<div className="flex max-h-80 flex-wrap gap-2 overflow-y-auto">
				{filtered.map((item) => (
					<ItemTile
						item={item}
						key={item.id}
						onClick={() => toggle(item.id)}
						selected={picked.has(item.id)}
						showPrice
						size="md"
					/>
				))}
			</div>
		</div>
	);
}

/** "Selected items (n / max)", their value, the limit note and the picked tiles. */
export function PickedBox({
	chosen,
	maxItems,
	showLimit,
	capHit,
	onToggle,
}: {
	chosen: { items: ItemView[]; total: number };
	maxItems?: number;
	showLimit: boolean;
	capHit: boolean;
	onToggle: (item: ItemView) => void;
}) {
	const count = formatNumberFull(chosen.items.length);
	const limit = maxItems === undefined ? "" : formatNumberFull(maxItems);
	const countOfMax = limit ? `${count} / ${limit}` : count;
	const more = chosen.items.length - SHOWN_PICKED;
	return (
		<div className="space-y-1.5">
			<div className="flex items-center justify-between gap-2 text-sm">
				<span className="font-medium">
					Selected items{" "}
					<span className="font-mono text-muted-foreground tabular-nums">
						({countOfMax})
					</span>
				</span>
				<span className="inline-flex items-center gap-1 font-mono tabular-nums">
					<CreditsIcon className="size-3.5" />
					<Credits cents={chosen.total} />
				</span>
			</div>
			{limit && showLimit ? (
				<p className="text-muted-foreground text-xs" role="status">
					Limit reached: at most {limit} items.
					{capHit ? " Remove some to pick others." : ""}
				</p>
			) : null}
			<div className="min-h-12 rounded-md border border-dashed p-2">
				{chosen.items.length === 0 ? (
					<p className="py-2 text-center text-muted-foreground text-xs">
						Select items from your inventory below.
					</p>
				) : (
					<div className="flex flex-wrap items-center gap-1">
						{chosen.items.slice(0, SHOWN_PICKED).map((item) => (
							<ItemTile
								item={item}
								key={item.id}
								onClick={() => onToggle(item)}
								selected
							/>
						))}
						{more > 0 ? (
							<span className="px-1 font-mono text-muted-foreground text-xs tabular-nums">
								+{formatNumberFull(more)} more
							</span>
						) : null}
					</div>
				)}
			</div>
		</div>
	);
}
