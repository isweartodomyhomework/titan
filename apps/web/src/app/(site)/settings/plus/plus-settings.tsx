"use client";

import type {
	PlayerSettingKey,
	PlayerSettingsPatch,
	PlayerSettingsResponse,
} from "@hype/contracts/player-settings";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
	InputGroupText,
} from "@hype/ui/components/input-group";
import { Label } from "@hype/ui/components/label";
import { SparklesIcon } from "lucide-react";
import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";

import { PlusDiscordRow } from "@/components/commerce/plus-discord";
import { PictureField } from "@/components/core/picture-field";
import {
	ColourInput,
	colourStyle,
	isColour,
	LockBadge,
	SettingSelect,
} from "@/components/core/player-setting-rows";
import {
	SettingRow,
	SettingsCard,
	SettingsSkeleton,
} from "@/components/core/setting-controls";
import type { SettingsResponse } from "@/components/core/types";
import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import {
	errorMessage,
	useSaveSettings,
	useSettings,
} from "@/components/core/use-settings";
import { QueryError } from "@/components/site/query-state";
import { useMe } from "@/hooks/use-me";
import { formatDate } from "@/lib/format";
import {
	type ListedSetting,
	patchOf,
	type SettingValue,
	sentenceLabel,
	settingsIn,
} from "@/lib/player-settings";
import { settingAnchor } from "@/lib/settings-index";
import { toast } from "@/lib/toast";

import { InGamePreview } from "./in-game-preview";

const PLUS_SETTINGS = settingsIn("plus");
const IN_GAME = PLUS_SETTINGS.filter(({ usedBy }) => usedBy.includes("game"));
const ON_PROFILE = PLUS_SETTINGS.filter(
	({ usedBy }) => !usedBy.includes("game")
);

interface FieldProps {
	locked: boolean;
	onChange: (value: SettingValue) => void;
	setting: ListedSetting;
	value: SettingValue;
}

/** Text or a colour: its name over the box. */
function TypedField({ locked, onChange, setting, value }: FieldProps) {
	const id = `plus-${setting.key}`;
	const label = sentenceLabel(setting.label);
	const lock = locked ? <LockBadge access={setting.access} /> : null;
	return (
		<div className="space-y-1.5" id={settingAnchor(setting.key)}>
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<Label htmlFor={id}>{label}</Label>
				{lock}
			</div>
			{setting.type === "colour" ? (
				<ColourInput
					alpha={setting.alpha}
					disabled={locked}
					id={id}
					label={label}
					onChange={onChange}
					value={String(value)}
				/>
			) : (
				<Input
					disabled={locked}
					id={id}
					maxLength={setting.type === "text" ? setting.maxLength : undefined}
					onChange={(event) => onChange(event.target.value)}
					placeholder={setting.key === "customTitle" ? "Supporter" : undefined}
					value={String(value)}
				/>
			)}
			{setting.description ? (
				<p className="text-muted-foreground text-xs">{setting.description}</p>
			) : null}
		</div>
	);
}

/** A choice: one settings line with its dropdown. */
function ChoiceField({ locked, onChange, setting, value }: FieldProps) {
	const label = sentenceLabel(setting.label);
	return setting.type === "choice" || setting.type === "integer" ? (
		<SettingRow
			badge={locked ? <LockBadge access={setting.access} /> : undefined}
			description={setting.description}
			id={settingAnchor(setting.key)}
			label={label}
		>
			<SettingSelect
				disabled={locked}
				label={label}
				onChange={onChange}
				setting={setting}
				value={value as number | string}
			/>
		</SettingRow>
	) : null;
}

const isTyped = ({ type }: ListedSetting) =>
	type === "colour" || type === "text";

/** Some Titan+ settings: what is typed in a grid, then the choices as lines. */
function PlusFields({
	before,
	locked,
	onChange,
	settings,
	values,
}: {
	/** More fields at the start of the grid. */
	before?: ReactNode;
	locked: readonly PlayerSettingKey[];
	onChange: (key: PlayerSettingKey, value: SettingValue) => void;
	settings: readonly ListedSetting[];
	values: PlayerSettingsResponse["values"];
}) {
	const propsOf = (setting: ListedSetting) => ({
		locked: locked.includes(setting.key),
		onChange: (value: SettingValue) => onChange(setting.key, value),
		setting,
		value: values[setting.key],
	});
	return (
		<>
			<div className="grid gap-4 py-3 sm:grid-cols-2">
				{before}
				{settings.filter(isTyped).map((setting) => (
					<TypedField key={setting.key} {...propsOf(setting)} />
				))}
			</div>
			{settings
				.filter((setting) => !isTyped(setting))
				.map((setting) => (
					<ChoiceField key={setting.key} {...propsOf(setting)} />
				))}
		</>
	);
}

export function PlusSettings() {
	const account = useSettings();
	const settings = usePlayerSettings({ onFocus: true });
	if (account.isPending || settings.isPending) {
		return <SettingsSkeleton rows={2} />;
	}
	if (!(account.data && settings.data)) {
		return (
			<QueryError
				error={account.error ?? settings.error}
				onRetry={() => {
					account.refetch();
					settings.refetch();
				}}
				title="Couldn't load your settings"
			/>
		);
	}
	return (
		<>
			<PlusDiscordRow className="mb-4" returnTo="/settings/plus" signedIn />
			{account.data.plus.active ? (
				<PlusForm data={account.data} settings={settings.data} />
			) : (
				<PlusLocked data={account.data} settings={settings.data} />
			)}
		</>
	);
}

const nothing = () => undefined;

/** The in-game settings next to the game screen they change. */
function InGameCard({
	children,
	data,
	description,
	values,
}: {
	children: ReactNode;
	data: SettingsResponse;
	description: string;
	values: PlayerSettingsResponse["values"];
}) {
	const { data: me } = useMe();
	return (
		<SettingsCard description={description} title="In-game">
			<div className="grid gap-x-6 pt-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
				<div className="xl:sticky xl:top-20">
					<InGamePreview
						player={{
							level: data.identity.level,
							name: data.identity.name,
							plus: true,
							score: me?.profile?.score ?? null,
							status: data.general.statusText,
						}}
						values={values}
					/>
				</div>
				<div className="min-w-0">{children}</div>
			</div>
		</SettingsCard>
	);
}

/**
 * Without Titan+: how to get it, the profile settings locked, and the in-game
 * ones to try on the preview (nothing is saved).
 */
function PlusLocked({
	data,
	settings,
}: {
	data: SettingsResponse;
	settings: PlayerSettingsResponse;
}) {
	const [draft, setDraft] = useState<PlayerSettingsPatch>({});
	const values = { ...settings.values, ...draft };
	return (
		<>
			<SettingsCard description="Cosmetic perks for supporters." title="Titan+">
				<div className="flex flex-col items-start gap-3 py-4">
					<p className="text-muted-foreground text-sm">
						Custom profile URL and banner, name colour, in-game title, trails
						and target HUD colour are available to Titan+ members, from US$2.29
						/ month.
					</p>
					<Link className={buttonVariants({ size: "sm" })} href="/plus">
						<SparklesIcon />
						Get Titan+
					</Link>
				</div>
			</SettingsCard>
			<SettingsCard
				description="You can change these once you have Titan+."
				title="Titan+ settings"
			>
				<PlusFields
					locked={settings.lockedSettings}
					onChange={nothing}
					settings={ON_PROFILE}
					values={settings.values}
				/>
			</SettingsCard>
			<InGameCard
				data={data}
				description="Try a look on the screen. Saving it needs Titan+."
				values={values}
			>
				<PlusFields
					locked={[]}
					onChange={(key, value) =>
						setDraft((now) => ({ ...now, ...patchOf(key, value) }))
					}
					settings={IN_GAME}
					values={values}
				/>
			</InGameCard>
		</>
	);
}

function PlusForm({
	data,
	settings,
}: {
	data: SettingsResponse;
	settings: PlayerSettingsResponse;
}) {
	// The profile address and banner are not in the shared list.
	const [form, setForm] = useState({
		background: data.plus.background,
		customUrl: data.plus.customUrl,
	});
	const [draft, setDraft] = useState<PlayerSettingsPatch>({});
	const [problem, setProblem] = useState<string | null>(null);
	const saveProfile = useSaveSettings("plus", { silent: true });
	const saveSettings = useSavePlayerSettings();
	const saving = saveProfile.isPending || saveSettings.isPending;
	const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
		setForm({ ...form, [key]: value });

	const values = { ...settings.values, ...draft };
	const changed = PLUS_SETTINGS.filter(
		({ key }) => values[key] !== settings.values[key]
	);
	const profileChanged =
		form.background !== data.plus.background ||
		form.customUrl !== data.plus.customUrl;
	const coloursOk = PLUS_SETTINGS.every(
		(setting) =>
			setting.type !== "colour" ||
			isColour(String(values[setting.key]), setting.alpha)
	);

	const submit = async (event: FormEvent) => {
		event.preventDefault();
		setProblem(null);
		const patch: PlayerSettingsPatch = Object.assign(
			{},
			...changed.map(({ key }) => patchOf(key, values[key]))
		);
		try {
			// The address first: it can be taken, and then nothing is saved.
			if (profileChanged) {
				await saveProfile.mutateAsync(form);
			}
			if (changed.length > 0) {
				await saveSettings.mutateAsync(patch);
			}
			// What was typed while this was saving stays.
			setDraft((now) =>
				Object.fromEntries(
					Object.entries(now).filter(
						([key, value]) => patch[key as PlayerSettingKey] !== value
					)
				)
			);
			toast.success("Settings saved");
		} catch (error) {
			setProblem(errorMessage(error));
		}
	};
	const fields = {
		locked: settings.lockedSettings,
		onChange: (key: PlayerSettingKey, value: SettingValue) =>
			setDraft((now) => ({ ...now, ...patchOf(key, value) })),
		values,
	};
	return (
		<form className="space-y-4" onSubmit={submit}>
			<SettingsCard
				description={
					data.plus.plusUntil
						? `Active until ${formatDate(data.plus.plusUntil)}.`
						: "Active."
				}
				title="Profile"
			>
				<PlusFields
					{...fields}
					before={
						<>
							<div className="space-y-1.5">
								<Label htmlFor="custom-url">Profile URL</Label>
								<InputGroup>
									<InputGroupAddon>
										<InputGroupText className="font-mono text-xs">
											/p/
										</InputGroupText>
									</InputGroupAddon>
									<InputGroupInput
										id="custom-url"
										maxLength={32}
										onChange={(e) =>
											set(
												"customUrl",
												e.target.value.replace(/[^a-z0-9]/gi, "")
											)
										}
										placeholder="yourname"
										value={form.customUrl}
									/>
								</InputGroup>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="banner">Profile banner</Label>
								<PictureField
									id="banner"
									maxLength={512}
									onChange={(address) => set("background", address.trim())}
									value={form.background}
								/>
							</div>
						</>
					}
					settings={ON_PROFILE}
				/>
				<SettingRow label="Preview">
					<span className="font-medium" style={colourStyle(values.nameColor)}>
						{data.identity.name}
					</span>
				</SettingRow>
			</SettingsCard>
			<InGameCard
				data={data}
				description="Shown on the game servers."
				values={values}
			>
				<PlusFields {...fields} settings={IN_GAME} />
			</InGameCard>
			<div className="flex flex-wrap items-center justify-end gap-3">
				<p className="text-destructive text-sm" role="alert">
					{problem ? `Not saved. ${problem}` : null}
				</p>
				<Button
					disabled={
						!(coloursOk && (changed.length > 0 || profileChanged)) || saving
					}
					type="submit"
				>
					{saving ? "Saving…" : "Save Titan+ settings"}
				</Button>
			</div>
		</form>
	);
}
