"use client";

import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { PRESETS } from "./constants";
import { toastError, useInvalidateInventory } from "./hooks";
import type { LoadoutSlotDef } from "./types";

export interface EquipOption {
	label: string;
	value: string;
}

/** Loadout presets as select options ("0" shows as "Loadout A"). */
export const presetOptions = (): EquipOption[] =>
	PRESETS.map((letter, i) => ({
		label: `Loadout ${letter}`,
		value: String(i),
	}));

/** Loadout slots as select options ("16" shows as "Trail"). */
export const slotOptions = (slots: LoadoutSlotDef[]): EquipOption[] =>
	slots.map((s) => ({ label: s.label, value: String(s.slot) }));

/**
 * The preset and slot pickers of the inspect dialog: a menu on a computer, a
 * bottom drawer on a phone (#631). Both show the option's label ("Loadout
 * A", "Trail"), never the raw value ("0", "16").
 */
export function EquipTargetSelects({
	preset,
	slot,
	slots,
	onPreset,
	onSlot,
}: {
	preset: string;
	slot: string | null;
	slots: LoadoutSlotDef[];
	onPreset: (value: string) => void;
	onSlot: (value: string) => void;
}) {
	const presets = presetOptions();
	const slotItems = slotOptions(slots);
	return (
		<>
			<OptionSelect
				aria-label="Loadout preset"
				onValueChange={onPreset}
				options={presets}
				value={preset}
			/>
			<OptionSelect
				aria-label="Loadout slot"
				onValueChange={onSlot}
				options={slotItems}
				placeholder="Select a slot"
				value={slot ?? ""}
			/>
		</>
	);
}

/** equip_item.php: put the inspected copy into a preset slot. */
export function EquipPanel({
	itemId,
	slots,
	onDone,
}: {
	itemId: string;
	slots: LoadoutSlotDef[];
	onDone: () => void;
}) {
	const invalidate = useInvalidateInventory();
	const [preset, setPreset] = useState("0");
	const [slot, setSlot] = useState<string | null>(
		slots.length === 1 ? String(slots[0]?.slot) : null
	);
	const equip = useMutation({
		mutationFn: () =>
			api.put(`/api/inventory/loadout/${preset}/${slot}`, {
				inventoryId: itemId,
			}),
		onError: toastError,
		onSuccess: async () => {
			toast.success(`Equipped to Loadout ${PRESETS[Number(preset)]}`);
			await invalidate();
			onDone();
		},
	});
	return (
		<div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
			<EquipTargetSelects
				onPreset={setPreset}
				onSlot={setSlot}
				preset={preset}
				slot={slot}
				slots={slots}
			/>
			<Button
				className="sm:col-span-2"
				disabled={!slot || equip.isPending}
				onClick={() => equip.mutate()}
			>
				Equip
			</Button>
		</div>
	);
}
