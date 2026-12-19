"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CircleSlashIcon, ShuffleIcon } from "lucide-react";

import { ItemPickerDialog } from "@/components/items/picker/item-picker";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { PRESETS } from "./constants";
import { INVENTORY_KEY, toastError, useInvalidateInventory } from "./hooks";
import { EMPTY_POOL_WARNING } from "./loadout-slot-tile";
import type {
	InventoryRow,
	LoadoutSlotResponse,
	LoadoutSlotView,
} from "./types";

type Change = { inventoryId: string } | { random: true } | null;

/** Empty slot and Random item, above the search like the items' own tiles. */
function SlotChoices({
	busy,
	noFavourites,
	onChange,
}: {
	busy: boolean;
	noFavourites: boolean;
	onChange: (body: Change) => void;
}) {
	return (
		<div className="flex flex-col gap-1.5">
			<div className="grid grid-cols-2 gap-2">
				<Button
					disabled={busy}
					onClick={() => onChange(null)}
					variant="outline"
				>
					<CircleSlashIcon aria-hidden="true" />
					Empty slot
				</Button>
				<Button
					disabled={busy}
					onClick={() => onChange({ random: true })}
					variant="outline"
				>
					<ShuffleIcon aria-hidden="true" />
					Random item
				</Button>
			</div>
			<p className="text-muted-foreground text-xs">
				Random item picks one of your favourite items that fit this slot, and
				again every time you connect.
				{noFavourites ? (
					<span className="text-warning"> {EMPTY_POOL_WARNING}</span>
				) : null}
			</p>
		</div>
	);
}

/**
 * "Select item to equip" for one loadout slot (#158, #937): the site's
 * shared item picker with search, filters and sort, plus Empty slot and
 * Random item. A tap equips at once. A chunk of its own: loadout-manager.tsx
 * loads it when a slot is first pressed.
 */
export function SlotPicker({
	target,
	onClose,
}: {
	target: { preset: number; slot: LoadoutSlotView } | null;
	onClose: () => void;
}) {
	const invalidate = useInvalidateInventory();
	const category = target?.slot.category ?? "";
	const options = useQuery({
		enabled: Boolean(target),
		queryFn: () =>
			api.get<{ items: InventoryRow[] }>("/api/inventory/loadout/options", {
				category,
			}),
		queryKey: [...INVENTORY_KEY, "loadout-options", category],
	});

	const change = useMutation({
		mutationFn: (body: Change) => {
			if (!target) {
				return Promise.resolve(null);
			}
			const path = `/api/inventory/loadout/${target.preset}/${target.slot.slot}`;
			return body
				? api.put<LoadoutSlotResponse>(path, body)
				: api.delete<LoadoutSlotResponse>(path);
		},
		onError: toastError,
		onSuccess: async (res) => {
			const slot = res?.slot;
			if (slot?.random && slot.poolSize === 0) {
				toast.warning(EMPTY_POOL_WARNING);
			} else if (slot?.random && slot.rolled) {
				toast.success(
					`Random Item: ${slot.rolled.quality} ${plainText(slot.rolled.name)} for now`
				);
			}
			await invalidate();
			onClose();
		},
	});
	const apply = (body: Change) => {
		if (!change.isPending) {
			change.mutate(body);
		}
	};
	const kind = itemTypeName(category);

	return (
		<ItemPickerDialog
			description={
				target
					? `${target.slot.label} · Preset ${PRESETS[target.preset]}`
					: null
			}
			doneLabel="Close"
			empty={
				<p className="text-muted-foreground text-sm">
					You do not own any {kind} items.
				</p>
			}
			error={options.error}
			items={options.data?.items}
			loading={options.isPending}
			meta={(row) => (row.favourite ? "Favourite" : null)}
			onOpenChange={(open) => (open ? null : onClose())}
			onRetry={() => options.refetch()}
			onToggle={(row) => apply({ inventoryId: row.id })}
			open={Boolean(target)}
			picked={[]}
			title="Select item to equip"
			toolbar={
				<SlotChoices
					busy={change.isPending}
					noFavourites={Boolean(
						options.data && !options.data.items.some((row) => row.favourite)
					)}
					onChange={apply}
				/>
			}
		/>
	);
}
