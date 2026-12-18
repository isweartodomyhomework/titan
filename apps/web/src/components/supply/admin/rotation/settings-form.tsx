"use client";

import type {
	SupplyDropAdmin,
	SupplyDropQuality,
	SupplyDropSettings,
} from "@hype/contracts/supply-drop";
import { Button } from "@hype/ui/components/button";
import { useId, useState } from "react";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";

import {
	type DealsDraft,
	type RarityDraft,
	readSettings,
	type SettingsDraft,
	settingsDraftOf,
} from "./settings-draft";
import {
	type FieldWiring,
	NumField,
	RarityGrid,
	ShelfSwitch,
} from "./settings-fields";
import { ROTATION_API, useRotationWrite } from "./use-rotation";

type TopKey = "markupPercent" | "maxCount" | "minCount" | "perPlayerLimit";

const DEAL_FIELDS: {
	key: Exclude<keyof DealsDraft, "enabled">;
	label: string;
	hint?: string;
	money?: boolean;
}[] = [
	{ key: "minCount", label: "Fewest deals" },
	{ key: "maxCount", label: "Most deals" },
	{
		hint: "Deals come from this share of the shop, priciest first.",
		key: "topPercent",
		label: "Priciest share of the shop (%)",
	},
	{
		hint: "Dearer shop items are never a deal.",
		key: "maxItemPrice",
		label: "Dearest item (credits)",
		money: true,
	},
	{
		hint: "The most common discount. Steps of 5%.",
		key: "minDiscount",
		label: "Lowest discount (%)",
	},
	{
		hint: "The rarest discount. Steps of 5%.",
		key: "maxDiscount",
		label: "Highest discount (%)",
	},
	{ key: "minStock", label: "Units of the priciest deal" },
	{ key: "maxStock", label: "Units of the cheapest deal" },
	{ key: "perPlayerLimit", label: "Per player" },
];

/**
 * Both shelves' settings, checked with the contract schema before they are
 * sent. Mount it with a key of the saved settings so a save (or a change by
 * another staff member) starts it over.
 */
export function SettingsForm({
	settings,
	onReset,
}: {
	settings: SupplyDropSettings;
	/** Start the form over from `settings` (drops the edits and errors). */
	onReset: () => void;
}) {
	const base = useId();
	const form = useFormErrors();
	const attempt = useAttemptKey();
	const [draft, setDraft] = useState<SettingsDraft>(() =>
		settingsDraftOf(settings)
	);
	const dirty =
		JSON.stringify(draft) !== JSON.stringify(settingsDraftOf(settings));

	const save = useRotationWrite(
		(body: SupplyDropSettings) =>
			api
				.put<SupplyDropAdmin>(`${ROTATION_API}/settings`, body, {
					idempotencyKey: attempt.keyFor(body),
				})
				.then(
					(view) => {
						attempt.reset();
						return view;
					},
					(error: unknown) => {
						attempt.settle(error);
						throw error;
					}
				),
		() => "Daily rotation settings saved"
	);

	const id = (path: string) => `${base}-${path.replaceAll(".", "-")}`;
	const wiring: FieldWiring = {
		clear: (path) => form.clear(id(path)),
		error: (path) => form.error(id(path)),
		id,
		invalid: (path) => form.invalid(id(path)),
	};
	const setTop = (key: TopKey, value: string) =>
		setDraft((d) => ({ ...d, [key]: value }));
	const setDeal = <K extends keyof DealsDraft>(key: K, value: DealsDraft[K]) =>
		setDraft((d) => ({ ...d, deals: { ...d.deals, [key]: value } }));
	const setRarity = (
		quality: SupplyDropQuality,
		key: keyof RarityDraft,
		value: string
	) =>
		setDraft((d) => ({
			...d,
			rarities: {
				...d.rarities,
				[quality]: { ...d.rarities[quality], [key]: value },
			},
		}));

	const checks = () => {
		const read = readSettings(draft);
		return Object.fromEntries(
			Object.entries(read.errors ?? {}).map(([path, message]) => [
				id(path),
				message,
			])
		);
	};
	const submit = () => {
		const read = readSettings(draft);
		if (read.settings) {
			save.mutate(read.settings);
		}
	};
	const top = (key: TopKey, label: string, hint?: string) => (
		<NumField
			hint={hint}
			label={label}
			onChange={(value) => setTop(key, value)}
			path={key}
			value={draft[key]}
			wiring={wiring}
		/>
	);

	return (
		<form
			className="space-y-4 rounded-xl bg-card p-4"
			noValidate
			onSubmit={form.onSubmit(submit, checks)}
		>
			<div>
				<h3 className="font-semibold text-base">Settings</h3>
				<p className="text-muted-foreground text-sm">
					Changes apply from the next rotation. Turning a shelf off leaves
					today's offers on sale; turning one on fills it at once when today has
					no rotation yet.
				</p>
			</div>
			<div className="grid gap-6 lg:grid-cols-2">
				<fieldset className="space-y-4">
					<legend className="mb-2 font-medium text-sm">Daily drop</legend>
					<ShelfSwitch
						checked={draft.enabled}
						id={id("enabled")}
						label="Rare items the shop does not sell, from the pool"
						onChange={(checked) =>
							setDraft((d) => ({ ...d, enabled: checked }))
						}
					/>
					<div className="grid gap-4 sm:grid-cols-2">
						{top("minCount", "Fewest items")}
						{top("maxCount", "Most items")}
						{top(
							"markupPercent",
							"Markup on the market price (%)",
							"100 = the 30-day Marketplace median, used for items sold 3 or more times."
						)}
						{top("perPlayerLimit", "Per player")}
					</div>
					<RarityGrid
						onChange={setRarity}
						rarities={draft.rarities}
						wiring={wiring}
					/>
				</fieldset>
				<fieldset className="space-y-4">
					<legend className="mb-2 font-medium text-sm">Daily deals</legend>
					<ShelfSwitch
						checked={draft.deals.enabled}
						id={id("deals.enabled")}
						label="Pricey shop items at a discount, shop price struck through"
						onChange={(checked) => setDeal("enabled", checked)}
					/>
					<div className="grid gap-4 sm:grid-cols-2">
						{DEAL_FIELDS.map((field) => (
							<NumField
								hint={field.hint}
								key={field.key}
								label={field.label}
								money={field.money}
								onChange={(value) => setDeal(field.key, value)}
								path={`deals.${field.key}`}
								value={draft.deals[field.key]}
								wiring={wiring}
							/>
						))}
					</div>
				</fieldset>
			</div>
			{form.summary()}
			<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				{dirty ? (
					<Button onClick={onReset} type="button" variant="outline">
						Undo changes
					</Button>
				) : null}
				<Button disabled={save.isPending} type="submit">
					Save settings
				</Button>
			</div>
		</form>
	);
}
