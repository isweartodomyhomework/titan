"use client";

import type { CasinoStakeGroups } from "@hype/contracts/casino";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Input } from "@hype/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ListChecksIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import {
	type Dispatch,
	memo,
	type SetStateAction,
	type UIEvent,
	useCallback,
	useState,
} from "react";
import { ItemTile } from "@/components/coinflip/bits";
import type { ItemView } from "@/components/coinflip/types";
import { MoreSkeleton } from "@/components/site/load-more";
import { QueryError, SkeletonList } from "@/components/site/query-state";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useCursorList } from "./cursor-list";
import { addAll, copiesOf, shownLine, togglePick } from "./pick-limit";
import { PickedBox, STAKE_ITEMS_KEY } from "./stake-item-picker";

const CASINO_KEY = [...STAKE_ITEMS_KEY, "casino"] as const;
/** Items per page: enough to fill the list, light on a phone. */
const PAGE = 100;
/** Load the next page this close (px) to the end of the list. */
const NEAR_END = 400;

/** One inventory item; memoised, as the list can grow to thousands. */
const PickTile = memo(function PickTileView({
	item,
	selected,
	onToggle,
}: {
	item: ItemView;
	selected: boolean;
	onToggle: (item: ItemView) => void;
}) {
	return (
		<ItemTile
			item={item}
			onClick={() => onToggle(item)}
			selected={selected}
			showPrice
			size="md"
		/>
	);
});

/**
 * Pick items from the caller's inventory for the lottery or a giveaway. The
 * list loads in pages and the search runs on the server over the whole
 * inventory, so any item can be found however many there are. The parent
 * holds the picked items: they stay picked while the list shows others.
 */
export function CasinoItemPicker({
	picked,
	onChange,
	maxItems,
	bulk = false,
}: {
	picked: ItemView[];
	onChange: Dispatch<SetStateAction<ItemView[]>>;
	maxItems?: number;
	/** "Select all" and "Clear" buttons, for games that take many items (giveaways). */
	bulk?: boolean;
}) {
	const queryClient = useQueryClient();
	const [search, setSearch] = useState("");
	const q = useDebouncedValue(search.trim(), 300);
	const { first, items, query } = useCursorList<ItemView>({
		limit: PAGE,
		params: { search: q || undefined },
		path: "/api/casino/stake-items",
		queryKey: [...CASINO_KEY, q],
	});
	const total = first?.total ?? items.length;
	const atCap = maxItems !== undefined && picked.length >= maxItems;
	const toggle = useCallback(
		(item: ItemView) => onChange((now) => togglePick(now, item, maxItems)),
		[onChange, maxItems]
	);
	const selectAll = useMutation({
		mutationFn: () =>
			api.get<CasinoStakeGroups>("/api/casino/stake-items/all", {
				search: q || undefined,
			}),
		onError: (error) => toast.error(error.message),
		onSuccess: ({ groups }) =>
			onChange((now) => addAll(now, copiesOf(groups), maxItems)),
	});

	const loadMore = () => {
		if (query.hasNextPage && !query.isFetching) {
			query.fetchNextPage();
		}
	};
	const onScroll = (e: UIEvent<HTMLDivElement>) => {
		const el = e.currentTarget;
		const left = el.scrollHeight - el.scrollTop - el.clientHeight;
		if (left < NEAR_END && !query.isFetchNextPageError) {
			loadMore();
		}
	};

	if (first && total === 0 && q === "" && picked.length === 0) {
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
				capHit={atCap}
				chosen={{
					items: picked,
					total: picked.reduce((sum, item) => sum + item.price, 0),
				}}
				maxItems={maxItems}
				onToggle={toggle}
				showLimit={atCap}
			/>

			<div className="flex items-center gap-2">
				<div className="relative flex-1">
					<SearchIcon className="absolute top-2 left-2 size-4 text-muted-foreground" />
					<Input
						aria-label="Search your inventory"
						className="pl-8"
						maxLength={100}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search your inventory"
						value={search}
					/>
				</div>
				<Button
					aria-label="Refresh"
					onClick={() => {
						onChange([]);
						queryClient.resetQueries({ queryKey: CASINO_KEY });
					}}
					size="icon"
					variant="outline"
				>
					<RefreshCwIcon />
				</Button>
			</div>
			<div className="flex min-h-8 flex-wrap items-center gap-2">
				{bulk ? (
					<>
						<Button
							disabled={total === 0 || atCap || selectAll.isPending}
							onClick={() => selectAll.mutate()}
							size="sm"
							variant="outline"
						>
							<ListChecksIcon />
							{q ? "Select all found" : "Select all"}
						</Button>
						<Button
							disabled={picked.length === 0}
							onClick={() => onChange([])}
							size="sm"
							variant="ghost"
						>
							Clear
						</Button>
					</>
				) : null}
				{first ? (
					<span
						className="ml-auto text-muted-foreground text-xs tabular-nums"
						role="status"
					>
						{shownLine(items.length, total, q !== "")}
					</span>
				) : null}
			</div>

			<PickList
				failed={query.isFetchNextPageError}
				items={items}
				list={query}
				onLoadMore={() => query.fetchNextPage()}
				onScroll={onScroll}
				onToggle={toggle}
				picked={picked}
			/>
		</div>
	);
}

/** The scrolling tiles with their loading, error and "nothing found" states. */
function PickList({
	failed,
	items,
	list,
	onLoadMore,
	onScroll,
	onToggle,
	picked,
}: {
	failed: boolean;
	items: ItemView[];
	list: ReturnType<typeof useCursorList<ItemView>>["query"];
	onLoadMore: () => void;
	onScroll: (e: UIEvent<HTMLDivElement>) => void;
	onToggle: (item: ItemView) => void;
	picked: ItemView[];
}) {
	const pickedIds = new Set(picked.map((item) => item.id));
	if (list.isPending) {
		return (
			<div className="flex max-h-80 flex-wrap gap-2 overflow-hidden">
				<SkeletonList className="size-16" count={32} />
			</div>
		);
	}
	if (list.error && items.length === 0) {
		return (
			<QueryError
				error={list.error}
				onRetry={() => list.refetch()}
				title="Couldn't load your inventory items"
			/>
		);
	}
	if (items.length === 0) {
		return (
			<p className="py-6 text-center text-muted-foreground text-sm">
				No items found.
			</p>
		);
	}
	return (
		<div className="max-h-80 space-y-2 overflow-y-auto" onScroll={onScroll}>
			<div className="flex flex-wrap gap-2">
				{items.map((item) => (
					<PickTile
						item={item}
						key={item.id}
						onToggle={onToggle}
						selected={pickedIds.has(item.id)}
					/>
				))}
			</div>
			{list.isFetchingNextPage ? <MoreSkeleton /> : null}
			{list.hasNextPage && !list.isFetchingNextPage ? (
				<Button className="w-full" onClick={onLoadMore} variant="outline">
					{failed ? "Couldn't load more. Retry" : "Load more"}
				</Button>
			) : null}
		</div>
	);
}
