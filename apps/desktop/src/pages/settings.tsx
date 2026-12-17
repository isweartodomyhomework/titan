import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { Progress } from "@hype/ui/components/progress";
import { Separator } from "@hype/ui/components/separator";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "cn";
import {
	FolderSearchIcon,
	PanelLeftIcon,
	PowerIcon,
	RotateCcwIcon,
	ScrollTextIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { AccountNote } from "../components/account-note";
import { LicensesDialog } from "../components/licenses-dialog";
import { Dot, PageBody, PageHeader } from "../components/page";
import { SeasonNote, SeasonPreview } from "../components/season-settings";
import { ThemePill } from "../components/theme-choice";
import { useRestartToUpdate } from "../components/update-prompt";
import { keepOnPc } from "../lib/account-settings";
import { setCustomising } from "../lib/nav-layout-store";
import {
	keys,
	useAccount,
	useAppInfo,
	useCommand,
	useGame,
	useSettings,
} from "../lib/queries";
import { setSeasonalEffects, useSeasonalEffects } from "../lib/season-effects";
import { pickFolder } from "../lib/tauri";
import type { PcSetting } from "../lib/types";
import {
	downloadPercent,
	updateDescription,
	useUpdateStatus,
} from "../lib/updates";

const MAX_CONCURRENCY = 16;

/** Parses the typed concurrency, clamped to 1–16; `fallback` when not a number. */
export function clampConcurrency(text: string, fallback: number): number {
	const n = Number.parseInt(text, 10);
	if (Number.isNaN(n)) {
		return fallback;
	}
	return Math.min(MAX_CONCURRENCY, Math.max(1, n));
}

/** Ids of a settings row's label and control (`<Label htmlFor>` + `aria-labelledby`). */
const rowIds = (id: string) => ({ control: id, label: `${id}-label` });

function Row({
	children,
	description,
	id,
	label,
}: {
	children: ReactNode;
	description?: ReactNode;
	/** Id of the row's main control, which the label names. */
	id?: string;
	label: string;
}) {
	return (
		<div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 py-4">
			<div className="min-w-48 flex-1">
				<Label
					htmlFor={id ? rowIds(id).control : undefined}
					id={id ? rowIds(id).label : undefined}
				>
					{label}
				</Label>
				{description ? (
					<p className="mt-1 text-muted-foreground text-xs">{description}</p>
				) : null}
			</div>
			<div className="flex shrink-0 flex-wrap items-center gap-2">
				{children}
			</div>
		</div>
	);
}

function SectionTitle({
	children,
	className,
	id,
}: {
	children: ReactNode;
	className?: string;
	id: string;
}) {
	return (
		<h2
			className={cn(
				"font-medium text-muted-foreground text-xs uppercase tracking-wider",
				className
			)}
			id={id}
		>
			{children}
		</h2>
	);
}

/** The Updates row's control: check, how far the download is, or restart. */
function UpdateAction() {
	const status = useUpdateStatus().data;
	const restart = useRestartToUpdate();
	const check = useCommand("check_for_update");
	if (status?.phase === "ready") {
		return (
			<Button
				disabled={restart.isPending}
				onClick={() => restart.mutate(undefined)}
			>
				<RotateCcwIcon data-icon="inline-start" />
				Restart to update
			</Button>
		);
	}
	if (status?.phase === "downloading") {
		return (
			<Progress
				aria-label="Update download"
				className="w-40"
				value={downloadPercent(status.downloaded, status.total)}
			/>
		);
	}
	return (
		<Button
			disabled={
				!status?.configured || check.isPending || status.phase === "checking"
			}
			onClick={() => check.mutate(undefined)}
			variant="outline"
		>
			Check for updates
		</Button>
	);
}

/**
 * One column up to 64rem of page width; beyond it Game and Content sit on
 * the left and App on the right, so rows never stretch across the window.
 */
export function SettingsPage() {
	const settings = useSettings();
	const game = useGame();
	const info = useAppInfo();
	const signedIn = Boolean(useAccount().data);
	const update = useCommand(
		"update_settings",
		[keys.settings, keys.game, keys.content, keys.custom],
		{
			success: () => "Settings saved",
		}
	);
	const openLogs = useCommand("open_logs_dir");
	const quit = useCommand("quit_app");
	const updates = useUpdateStatus();
	const effects = useSeasonalEffects();
	const [launchOptions, setLaunchOptions] = useState("");
	// Typed text; committed (clamped) on blur / Enter, never per keystroke.
	const [concurrency, setConcurrency] = useState("");
	const s = settings.data;
	// One by one: a change elsewhere must not undo what is being typed.
	const savedOptions = s?.launchOptions;
	const savedConcurrency = s?.concurrency;

	useEffect(() => {
		if (savedOptions !== undefined) {
			setLaunchOptions(savedOptions);
		}
	}, [savedOptions]);
	useEffect(() => {
		if (savedConcurrency !== undefined) {
			setConcurrency(String(savedConcurrency));
		}
	}, [savedConcurrency]);

	const accountNote = (key: PcSetting, label: string) =>
		s && signedIn ? (
			<AccountNote
				disabled={update.isPending}
				kept={s.thisPcOnly?.includes(key) ?? false}
				label={label}
				onKeep={(keep) =>
					update.mutate({
						patch: { thisPcOnly: keepOnPc(s.thisPcOnly, key, keep) },
					})
				}
			/>
		) : null;

	const commitConcurrency = () => {
		if (!s) {
			return;
		}
		const next = clampConcurrency(concurrency, s.concurrency);
		setConcurrency(String(next));
		if (next !== s.concurrency) {
			update.mutate({ patch: { concurrency: next } });
		}
	};

	const chooseFolder = async () => {
		const path = await pickFolder(
			"Select your Team Fortress 2 folder",
			game.data?.pickFrom
		);
		if (path) {
			update.mutate({ patch: { tf2Path: path } });
		}
	};

	const g = game.data;
	return (
		<>
			<PageHeader title="Settings" />
			<PageBody className="grid @5xl:grid-cols-2 content-start gap-x-12">
				<section aria-labelledby="settings-game">
					<SectionTitle id="settings-game">Game</SectionTitle>
					<Row
						description={
							g?.install ? (
								<>
									{g.bottle ? (
										<span className="mb-1 block">Found in {g.bottle}</span>
									) : null}
									<span className="selectable break-words font-mono">
										{g.install.gameDir}
									</span>
								</>
							) : (
								(g?.error ?? "Detecting…")
							)
						}
						label="Team Fortress 2 folder"
					>
						{g?.install ? (
							<Badge variant="secondary">
								<Dot tone="ok" />
								{g.install.source === "manual" ? "Manual" : "Detected"}
							</Badge>
						) : (
							<Badge variant="destructive">Not found</Badge>
						)}
						{s?.tf2Path ? (
							<Button
								onClick={() => update.mutate({ patch: { tf2Path: null } })}
								size="icon"
								title="Use auto-detection"
								variant="ghost"
							>
								<RotateCcwIcon />
							</Button>
						) : null}
						<Button onClick={chooseFolder} variant="outline">
							<FolderSearchIcon data-icon="inline-start" />
							Choose…
						</Button>
					</Row>
					{g?.install && g.candidates.length > 1 ? (
						<Row
							description="TF2 is installed more than once. Downloads, Play and Connect use this one."
							id="tf2-install"
							label="Which TF2"
						>
							<OptionSelect
								className="w-72"
								disabled={update.isPending}
								id="tf2-install"
								onValueChange={(path) =>
									update.mutate({ patch: { tf2Path: path } })
								}
								options={g.candidates.map(({ bottle, path }) => ({
									label: bottle ?? path,
									title: path,
									value: path,
								}))}
								placeholder="A folder you chose"
								value={g.install.gameDir}
							/>
						</Row>
					) : null}
					{g && g.steamRoots.length > 0 ? (
						<p className="-mt-2 break-words pb-2 text-muted-foreground text-xs">
							Steam: {g.steamRoots.join(", ")} · {g.libraries.length} libraries
						</p>
					) : null}
					<Separator />
					<Row
						description={
							<>
								Passed to TF2 when you press Play here or in the tray.
								{accountNote("launchOptions", "Launch options")}
							</>
						}
						id="launch-options"
						label="Launch options"
					>
						<Input
							aria-label="Launch options"
							className="w-72 font-mono"
							id="launch-options"
							onChange={(e) => setLaunchOptions(e.target.value)}
							placeholder="-novid -high"
							value={launchOptions}
						/>
						<Button
							disabled={!s || launchOptions === s.launchOptions}
							onClick={() => update.mutate({ patch: { launchOptions } })}
							variant="outline"
						>
							Save
						</Button>
					</Row>
					<Separator />

					<SectionTitle className="mt-6" id="settings-content">
						Downloads
					</SectionTitle>
					<Row
						description={
							<>
								Update outdated Titan packs when the app starts.
								{accountNote("autoUpdateContent", "Auto-update content")}
							</>
						}
						id="auto-update"
						label="Auto-update content"
					>
						<Switch
							aria-labelledby={rowIds("auto-update").label}
							checked={s?.autoUpdateContent ?? false}
							id="auto-update"
							onCheckedChange={(v) =>
								update.mutate({ patch: { autoUpdateContent: v } })
							}
						/>
					</Row>
					<Separator />
					<Row
						description="Parallel file downloads (1–16)."
						id="concurrency"
						label="Download concurrency"
					>
						<Input
							aria-label="Download concurrency"
							className="w-20 font-mono"
							disabled={!s}
							id="concurrency"
							inputMode="numeric"
							max={MAX_CONCURRENCY}
							min={1}
							onBlur={commitConcurrency}
							onChange={(e) => setConcurrency(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									commitConcurrency();
								}
							}}
							type="number"
							value={concurrency}
						/>
					</Row>
					<Separator />
				</section>
				<section aria-labelledby="settings-app">
					<SectionTitle className="@5xl:mt-0 mt-6" id="settings-app">
						App
					</SectionTitle>
					<Row
						description={
							signedIn ? "Saved to your titan.tf account." : undefined
						}
						id="theme"
						label="Theme"
					>
						<ThemePill id="theme" labelledBy={rowIds("theme").label} />
					</Row>
					<Separator />
					<Row
						description="Closing the window keeps Titan Launcher in the system tray."
						id="close-to-tray"
						label="Close to tray"
					>
						<Switch
							aria-labelledby={rowIds("close-to-tray").label}
							checked={s?.closeToTray ?? false}
							id="close-to-tray"
							onCheckedChange={(v) =>
								update.mutate({ patch: { closeToTray: v } })
							}
						/>
					</Row>
					<Separator />
					<Row
						description="Reorder the pages in the sidebar or hide the ones you don't use."
						label="Sidebar"
					>
						<Button onClick={() => setCustomising(true)} variant="outline">
							<PanelLeftIcon data-icon="inline-start" />
							Customise sidebar
						</Button>
					</Row>
					<Separator />
					<Row
						description={<SeasonNote />}
						id="seasonal-effects"
						label="Seasonal effects"
					>
						<Switch
							aria-labelledby={rowIds("seasonal-effects").label}
							checked={effects.enabled}
							id="seasonal-effects"
							onCheckedChange={setSeasonalEffects}
						/>
					</Row>
					<Separator />
					<Row
						description="Shows a season in the title bar for a few seconds."
						id="season-preview"
						label="Preview a season"
					>
						<SeasonPreview id="season-preview" />
					</Row>
					<Separator />
					<Row
						description={updateDescription(updates.data, info.data)}
						label="Updates"
					>
						<UpdateAction />
					</Row>
					<Separator />
					<Row
						description={
							<span className="font-mono">{info.data?.logDir ?? ""}</span>
						}
						label="Logs"
					>
						<Button
							onClick={() => openLogs.mutate(undefined)}
							variant="outline"
						>
							<ScrollTextIcon data-icon="inline-start" />
							Open logs
						</Button>
					</Row>
					<Separator />
					<Row
						description="Third-party software included in this app and its licenses."
						label="Open-source licenses"
					>
						<LicensesDialog />
					</Row>
					<Separator />
					<Row
						description="Stops downloads and removes the tray icon."
						label="Quit Titan Launcher"
					>
						<Button onClick={() => quit.mutate(undefined)} variant="outline">
							<PowerIcon data-icon="inline-start" />
							Quit
						</Button>
					</Row>
				</section>
			</PageBody>
		</>
	);
}
