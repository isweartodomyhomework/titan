"use client";

import {
	SUPPLY_DROP_QUALITIES,
	type SupplyDropQuality,
} from "@hype/contracts/supply-drop";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import type { ReactNode } from "react";
import { QualityDot } from "@/components/items/item-image";

import type { RarityDraft } from "./settings-draft";

/** Form wiring of one field, by its path in the settings. */
export interface FieldWiring {
	clear: (path: string) => void;
	error: (path: string) => ReactNode;
	id: (path: string) => string;
	invalid: (path: string) => {
		"aria-describedby"?: string;
		"aria-invalid"?: true;
	};
}

/** A typed number (whole, or credits with `money`), its label and hint. */
export function NumField({
	path,
	label,
	hint,
	money = false,
	value,
	onChange,
	wiring,
}: {
	path: string;
	label: string;
	hint?: string;
	money?: boolean;
	value: string;
	onChange: (value: string) => void;
	wiring: FieldWiring;
}) {
	const id = wiring.id(path);
	return (
		<div className="space-y-1">
			<Label htmlFor={id}>{label}</Label>
			<Input
				autoComplete="off"
				className="tabular-nums"
				id={id}
				inputMode={money ? "decimal" : "numeric"}
				onChange={(e) => {
					onChange(e.target.value);
					wiring.clear(path);
				}}
				value={value}
				{...wiring.invalid(path)}
			/>
			{wiring.error(path) ??
				(hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null)}
		</div>
	);
}

/** On/off switch of a shelf. */
export function ShelfSwitch({
	id,
	label,
	checked,
	onChange,
}: {
	id: string;
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return (
		<div className="flex items-center gap-2">
			<Switch checked={checked} id={id} onCheckedChange={onChange} />
			<Label htmlFor={id}>{label}</Label>
		</div>
	);
}

const RARITY_FIELDS: {
	key: keyof RarityDraft;
	label: string;
	money: boolean;
}[] = [
	{ key: "floorPrice", label: "floor price (credits)", money: true },
	{ key: "stock", label: "units", money: false },
	{ key: "weight", label: "weight", money: false },
];

/** Floor price, units and weight of every rarity, one row each. */
export function RarityGrid({
	rarities,
	onChange,
	wiring,
}: {
	rarities: Record<SupplyDropQuality, RarityDraft>;
	onChange: (
		quality: SupplyDropQuality,
		key: keyof RarityDraft,
		value: string
	) => void;
	wiring: FieldWiring;
}) {
	const columns = "grid grid-cols-[6.5rem_repeat(3,minmax(0,1fr))] gap-2";
	return (
		<div className="space-y-2">
			<div>
				<p className="font-medium text-sm">Per rarity</p>
				<p className="text-muted-foreground text-xs">
					Floor: the lowest price, and the price of an item without enough
					Marketplace sales. Units: stock of one pick. Weight: the chance of
					being picked against the other rarities (0 = never).
				</p>
			</div>
			<div aria-hidden className={`${columns} text-muted-foreground text-xs`}>
				<span>Rarity</span>
				<span>Floor ($)</span>
				<span>Units</span>
				<span>Weight</span>
			</div>
			{SUPPLY_DROP_QUALITIES.map((quality) => (
				<div className={`${columns} items-center`} key={quality}>
					<span className="flex items-center gap-1.5 truncate text-sm">
						<QualityDot quality={quality} />
						{quality}
					</span>
					{RARITY_FIELDS.map((field) => {
						const path = `rarities.${quality}.${field.key}`;
						const id = wiring.id(path);
						return (
							<div key={field.key}>
								<Label className="sr-only" htmlFor={id}>
									{quality} {field.label}
								</Label>
								<Input
									autoComplete="off"
									className="tabular-nums"
									id={id}
									inputMode={field.money ? "decimal" : "numeric"}
									onChange={(e) => {
										onChange(quality, field.key, e.target.value);
										wiring.clear(path);
									}}
									value={rarities[quality][field.key]}
									{...wiring.invalid(path)}
								/>
							</div>
						);
					})}
					{RARITY_FIELDS.map((field) => (
						<div
							className="col-span-full empty:hidden"
							key={`${field.key}-error`}
						>
							{wiring.error(`rarities.${quality}.${field.key}`)}
						</div>
					))}
				</div>
			))}
		</div>
	);
}
