"use client";

// The item picking of every casino game (coinflip, Super Jackpot, lottery,
// giveaways) on the site's shared item picker (#937). Each copy the player
// can stake is listed; one the game cannot take shows greyed out with the
// reason. A computer shows the picker in the dialog, a phone opens it as a
// bottom drawer.

import type { CasinoItem, CasinoStakeGroups } from "@hype/contracts/casino";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { cn } from "@hype/ui/lib/utils";
import {
	keepPreviousData,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { ListChecksIcon } from "lucide-react";
import {
	type Dispatch,
	type ReactNode,
	type SetStateAction,
	useMemo,
	useState,
} from "react";

import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { INVENTORY_KEY } from "@/components/inventory/hooks";
import {
	ItemPicker,
	ItemPickerDialog,
} from "@/components/items/picker/item-picker";
import { api } from "@/lib/api-client";
import { formatNumberFull } from "@/lib/format";

import { ItemStrip } from "./item-tile";
import { addAll, copiesOf, togglePick } from "./pick-limit";

/** Every stake list starts with this key. */
export const STAKE_ITEMS_KEY = ["stake-items"] as const;

/**
 * Refresh the stake lists and the inventory after items went into a game or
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

/** Why a game cannot take an item, or null when it can. */
export type StakeRule = (item: CasinoItem) => string | null;

type StakeItem = CasinoItem & { blocked: string | null; valueCents: number };

const NOTE = "Favourited items stay out of games, so they are not listed.";

function NoItems() {
	return (
		<Empty className="border">
			<EmptyHeader>
				<EmptyTitle>No items in your inventory</EmptyTitle>
				<EmptyDescription>
					Games take items straight from your inventory. {NOTE}
				</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}

/** "Picked (3 / 100)", their value and the first few picked items. */
function PickedSummary({
	picked,
	maxItems,
}: {
	picked: CasinoItem[];
	maxItems?: number;
}) {
	const count = formatNumberFull(picked.length);
	const total = picked.reduce((sum, item) => sum + item.price, 0);
	return (
		<div className="space-y-1.5">
			<div className="flex items-center justify-between gap-2 text-sm">
				<span className="font-medium">
					Picked{" "}
					<span className="font-mono text-muted-foreground tabular-nums">
						(
						{maxItems === undefined
							? count
							: `${count} / ${formatNumberFull(maxItems)}`}
						)
					</span>
				</span>
				<span className="inline-flex items-center gap-1 font-mono tabular-nums">
					<CreditsIcon className="size-3.5" />
					<Credits cents={total} />
				</span>
			</div>
			{picked.length > 0 ? <ItemStrip items={picked} max={12} /> : null}
		</div>
	);
}

/**
 * Pick items from the player's inventory for a game. The parent holds the
 * picked items, so they stay picked while a search shows others.
 */
export function StakePicker({
	picked,
	onChange,
	maxItems,
	blocked,
	bulk = false,
	extra,
}: {
	picked: CasinoItem[];
	onChange: Dispatch<SetStateAction<CasinoItem[]>>;
	maxItems?: number;
	/** The game's own rule (keep it stable: useCallback or module level). */
	blocked?: StakeRule;
	/** "Add all" and "Clear", for a game that takes many items (giveaways). */
	bulk?: boolean;
	/** The game's own controls over the list (a random pick by value). */
	extra?: ReactNode;
}) {
	const mobile = useIsMobile();
	const [open, setOpen] = useState(false);
	const [hint, setHint] = useState("");
	const [search, setSearch] = useState("");
	// The server searches when "Add all" should add only what is found, or
	// when the list cannot hold every copy the player has.
	const [remote, setRemote] = useState(bulk);
	const list = useQuery({
		placeholderData: keepPreviousData,
		queryFn: () =>
			api.get<CasinoStakeGroups>("/api/casino/stake-items/all", {
				search: search || undefined,
			}),
		queryKey: [...STAKE_ITEMS_KEY, "all", search],
	});
	const items = useMemo(
		() =>
			list.data
				? copiesOf(list.data.groups).map(
						(item): StakeItem => ({
							...item,
							blocked: blocked?.(item) ?? null,
							valueCents: item.price,
						})
					)
				: undefined,
		[list.data, blocked]
	);
	if (list.data && !remote && list.data.total > (items?.length ?? 0)) {
		setRemote(true);
	}
	const ids = useMemo(() => picked.map((item) => item.id), [picked]);
	const pickedSet = useMemo(() => new Set(ids), [ids]);
	const max = maxItems === undefined ? "" : formatNumberFull(maxItems);
	const toggle = (item: StakeItem) => {
		const full = maxItems !== undefined && picked.length >= maxItems;
		if (full && !pickedSet.has(item.id)) {
			setHint(`At most ${max} items. Take one out to pick another.`);
			return;
		}
		setHint("");
		onChange((now) => togglePick(now, item, maxItems));
	};
	const fresh = (items ?? []).filter(
		(item) => !(item.blocked || pickedSet.has(item.id))
	);
	const addFound = () => {
		const room =
			maxItems === undefined ? fresh.length : maxItems - picked.length;
		setHint(
			fresh.length > room ? `Added up to the limit of ${max} items.` : ""
		);
		onChange((now) => addAll(now, fresh, maxItems));
	};
	const toolbar =
		extra || bulk ? (
			<div className="flex flex-wrap items-center gap-2">
				{extra}
				{bulk ? (
					<>
						<Button
							disabled={
								fresh.length === 0 ||
								(maxItems !== undefined && picked.length >= maxItems)
							}
							onClick={addFound}
							size="sm"
							variant="outline"
						>
							<ListChecksIcon />
							{search ? "Add all found" : "Add all"}
						</Button>
						<Button
							disabled={picked.length === 0}
							onClick={() => {
								setHint("");
								onChange([]);
							}}
							size="sm"
							variant="ghost"
						>
							Clear
						</Button>
					</>
				) : null}
			</div>
		) : undefined;
	const common = {
		defaultSort: "value-desc" as const,
		empty: search ? (
			<p className="text-muted-foreground">{`No item matches "${search}".`}</p>
		) : (
			<NoItems />
		),
		error: list.error,
		items,
		loading: list.isPending,
		meta: (item: StakeItem) => <Credits cents={item.price} />,
		onRetry: () => list.refetch(),
		onSearch: remote ? setSearch : undefined,
		onToggle: toggle,
		picked: ids,
		toolbar,
	};
	const count = max
		? `${formatNumberFull(picked.length)} of ${max} picked`
		: `${formatNumberFull(picked.length)} picked`;
	return (
		<div className="space-y-3">
			<PickedSummary maxItems={maxItems} picked={picked} />
			{mobile ? (
				<>
					<Button
						className="w-full"
						onClick={() => setOpen(true)}
						variant="secondary"
					>
						{picked.length > 0 ? "Change items" : "Choose items"}
					</Button>
					<ItemPickerDialog
						{...common}
						description={NOTE}
						footer={hint || count}
						onOpenChange={setOpen}
						open={open}
						title="Pick items"
					/>
				</>
			) : (
				<ItemPicker
					{...common}
					className="h-[min(28rem,55dvh)] rounded-2xl bg-tint/50 p-3"
				/>
			)}
			<p
				aria-live="polite"
				className={cn(
					"min-h-4 text-xs",
					hint ? "text-warning" : "text-muted-foreground"
				)}
				role="status"
			>
				{hint || NOTE}
			</p>
		</div>
	);
}
