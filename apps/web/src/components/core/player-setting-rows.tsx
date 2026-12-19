"use client";

import type { PlayerSettingKey } from "@hype/contracts/player-settings";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { ColorPicker } from "@hype/ui/components/color-picker";
import { Input } from "@hype/ui/components/input";
import { Slider } from "@hype/ui/components/slider";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

import {
	type ListedSetting,
	lockReason,
	type SettingValue,
} from "@/lib/player-settings";
import { settingAnchor } from "@/lib/settings-index";

import { OptionSelect, SettingRow } from "./setting-controls";
import { useLastSave } from "./use-player-settings";
import { errorMessage } from "./use-settings";

const HEX = /^[0-9a-f]{6}$/i;
const SAVED_FOR_MS = 3000;

/** A complete colour, or none. */
export const isColour = (value: string): boolean =>
	value === "" || HEX.test(value);

/** A colour for `style`; nothing while there is none or it is half typed. */
export const colourStyle = (value: string) =>
	HEX.test(value) ? { color: `#${value}` } : undefined;

/** The reason a setting is locked, beside its name. */
export function LockBadge({ access }: Pick<ListedSetting, "access">) {
	return (
		<Badge variant="secondary">
			<LockIcon aria-hidden="true" />
			{lockReason(access)}
		</Badge>
	);
}

/** A card's "Saving…", "Saved" or "Not saved" for the settings it holds. */
export function SaveNote({ keys }: { keys: readonly PlayerSettingKey[] }) {
	const last = useLastSave(keys);
	const [seen, setSeen] = useState(0);
	const savedAt = last?.status === "success" ? last.at : 0;
	useEffect(() => {
		if (savedAt === 0) {
			return;
		}
		const timer = setTimeout(() => setSeen(savedAt), SAVED_FOR_MS);
		return () => clearTimeout(timer);
	}, [savedAt]);
	let text = "";
	if (last?.status === "pending") {
		text = "Saving…";
	} else if (last?.status === "error") {
		text = `Not saved. ${errorMessage(last.error)}`;
	} else if (savedAt > seen) {
		text = "Saved";
	}
	return (
		<p
			className={cn(
				"max-w-56 text-right text-xs",
				last?.status === "error" ? "text-destructive" : "text-muted-foreground"
			)}
			role="status"
		>
			{text}
		</p>
	);
}

/** The hex box and the picker of a colour setting. */
export function ColourInput({
	disabled,
	id,
	label,
	onChange,
	value,
}: {
	disabled?: boolean;
	id?: string;
	label: string;
	onChange: (value: string) => void;
	value: string;
}) {
	return (
		<div className="flex gap-2">
			<ColorPicker
				className="w-10"
				disabled={disabled}
				label={label}
				onValueChange={(hex) => onChange(hex.slice(1).toUpperCase())}
				value={HEX.test(value) ? value : null}
			/>
			<Input
				aria-invalid={!isColour(value)}
				aria-label={id ? undefined : label}
				className="font-mono"
				disabled={disabled}
				id={id}
				maxLength={7}
				onChange={(event) =>
					onChange(event.target.value.replace("#", "").toUpperCase())
				}
				placeholder="none"
				value={value}
			/>
		</div>
	);
}

type ChoiceSetting = Extract<ListedSetting, { type: "choice" | "integer" }>;
type RangeSetting = Extract<ListedSetting, { type: "integer" }>;

/** Every option of a choice; locked ones say why. */
function optionsOf(
	setting: Extract<ListedSetting, { type: "choice" }>,
	lockedOptions: readonly (number | string)[]
) {
	return setting.options.map(({ access, label, value }) =>
		lockedOptions.includes(value)
			? { disabled: true, label, note: lockReason(access), value }
			: { label, value }
	);
}

/** Base UI hands a one-thumb slider's value over as a number or a list. */
const thumbValue = (next: number | readonly number[], fallback: number) =>
	typeof next === "number" ? next : (next[0] ?? fallback);

/**
 * A stepped number (a volume, a percent) as a slider within the setting's own
 * min, max and step, its value beside it. Dragging or the arrow keys move it
 * at once; the change is saved when the thumb is let go, not on every step.
 */
export function SettingSlider({
	disabled,
	label,
	onChange,
	setting,
	value,
}: {
	disabled?: boolean;
	label: string;
	onChange: (value: number) => void;
	setting: RangeSetting;
	value: number;
}) {
	// Where the thumb is while it moves; the saved value otherwise.
	const [moving, setMoving] = useState<number | null>(null);
	const shown = moving ?? value;
	return (
		<div className="flex w-full items-center gap-3 sm:w-64">
			<Slider
				className="min-w-0 flex-1 py-2"
				disabled={disabled}
				max={setting.max}
				min={setting.min}
				onValueChange={(next) => setMoving(thumbValue(next, shown))}
				onValueCommitted={(next) => {
					const picked = thumbValue(next, shown);
					setMoving(null);
					if (picked !== value) {
						onChange(picked);
					}
				}}
				step={setting.step}
				thumbLabel={label}
				value={[shown]}
			/>
			<span
				aria-hidden="true"
				className="w-12 shrink-0 text-right text-sm tabular-nums"
			>
				{shown}
				{setting.unit}
			</span>
		</div>
	);
}

/** A choice as a dropdown (locked options say why), a stepped number as a slider. */
export function SettingSelect({
	disabled,
	label,
	lockedOptions = [],
	onChange,
	setting,
	value,
}: {
	disabled?: boolean;
	label: string;
	lockedOptions?: readonly (number | string)[];
	onChange: (value: number | string) => void;
	setting: ChoiceSetting;
	value: number | string;
}) {
	if (setting.type === "integer") {
		return (
			<SettingSlider
				disabled={disabled}
				label={label}
				onChange={onChange}
				setting={setting}
				value={Number(value)}
			/>
		);
	}
	return (
		<OptionSelect
			aria-label={label}
			disabled={disabled}
			onChange={onChange}
			options={optionsOf(setting, lockedOptions)}
			value={value}
		/>
	);
}

type DraftSetting = Extract<ListedSetting, { type: "colour" | "text" }>;

/** Text and colours are typed first and saved with a button. */
function DraftControl({
	disabled,
	label,
	onChange,
	setting,
	value,
}: {
	disabled: boolean;
	label: string;
	onChange: (value: string, onSaved: () => void) => void;
	setting: DraftSetting;
	value: string;
}) {
	// Kept until the save is through, so a refused text is not lost.
	const [draft, setDraft] = useState<string | null>(null);
	const shown = draft ?? value;
	const valid = setting.type === "text" || isColour(shown);
	return (
		<form
			className="flex w-full items-center gap-2 sm:w-72"
			onSubmit={(event) => {
				event.preventDefault();
				const next = shown.trim();
				setDraft(next);
				onChange(next, () => setDraft(null));
			}}
		>
			{setting.type === "colour" ? (
				<ColourInput
					disabled={disabled}
					label={label}
					onChange={setDraft}
					value={shown}
				/>
			) : (
				<Input
					aria-label={label}
					disabled={disabled}
					maxLength={setting.maxLength}
					onChange={(event) => setDraft(event.target.value)}
					value={shown}
				/>
			)}
			<Button
				disabled={disabled || !valid || shown.trim() === value}
				size="sm"
				type="submit"
			>
				Save
			</Button>
		</form>
	);
}

function SettingControl({
	disabled,
	label,
	lockedOptions,
	onChange,
	setting,
	value,
}: {
	disabled: boolean;
	label: string;
	lockedOptions?: readonly (number | string)[];
	onChange: (value: SettingValue, onSaved?: () => void) => void;
	setting: ListedSetting;
	value: SettingValue;
}) {
	switch (setting.type) {
		case "boolean": {
			const { inverted = false } = setting;
			return (
				<Switch
					aria-label={label}
					checked={Boolean(value) !== inverted}
					disabled={disabled}
					onCheckedChange={(on) => onChange(on !== inverted)}
				/>
			);
		}
		case "choice":
		case "integer":
			return (
				<SettingSelect
					disabled={disabled}
					label={label}
					lockedOptions={lockedOptions}
					onChange={onChange}
					setting={setting}
					value={value as number | string}
				/>
			);
		default:
			return (
				<DraftControl
					disabled={disabled}
					label={label}
					onChange={onChange}
					setting={setting}
					value={String(value)}
				/>
			);
	}
}

/**
 * One setting of the shared list as a settings line: its name and
 * description, the control its type asks for, and when the player may not
 * change it the control off with the reason beside the name.
 */
export function PlayerSettingRow({
	description,
	label,
	locked = false,
	lockedOptions,
	onChange,
	setting,
	value,
}: {
	/** In place of the list's description. */
	description?: ReactNode;
	/** In place of the list's name. */
	label?: string;
	locked?: boolean;
	lockedOptions?: readonly (number | string)[];
	onChange: (value: SettingValue, onSaved?: () => void) => void;
	setting: ListedSetting;
	value: SettingValue;
}) {
	const name = label ?? setting.label;
	const seasonal = setting.type === "boolean" && setting.seasonal;
	return (
		<SettingRow
			badge={
				locked || seasonal ? (
					<>
						{seasonal ? <Badge variant="secondary">Seasonal</Badge> : null}
						{locked ? <LockBadge access={setting.access} /> : null}
					</>
				) : undefined
			}
			description={description ?? setting.description}
			id={settingAnchor(setting.key)}
			label={name}
		>
			<SettingControl
				disabled={locked}
				label={name}
				lockedOptions={lockedOptions}
				onChange={onChange}
				setting={setting}
				value={value}
			/>
		</SettingRow>
	);
}
