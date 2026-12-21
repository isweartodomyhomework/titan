"use client";

// Mission Maker (#919): build a Mann vs. Machine mission wave by wave, check
// it as you go, and take it away as a .pop file the server runs. Missions
// that use rafmod's keys keep them, in "Other keys" fields and on import.

import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	CopyPlusIcon,
	FileUpIcon,
	Loader2Icon,
	PlusIcon,
	Trash2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { type Mission, newWave, withNewIds } from "@/lib/mvm/mission";

import { ChecksPanel } from "./checks-panel";
import { insertAfter, moveItem } from "./fields";
import { ImportPanel } from "./import-panel";
import {
	type Draft,
	loadActiveId,
	loadDrafts,
	newDraft,
	saveActiveId,
	saveDrafts,
} from "./mission-drafts";
import { SettingsCard } from "./settings-card";
import { SupportCard } from "./support-card";
import { WaveCard } from "./wave-card";

function MissionEditor({
	mission,
	onChange,
}: {
	mission: Mission;
	onChange: (mission: Mission) => void;
}) {
	const { waves } = mission;
	const setWaves = (next: Mission["waves"]) =>
		onChange({ ...mission, waves: next });
	return (
		<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
			<div className="grid min-w-0 gap-6">
				<SettingsCard mission={mission} onChange={onChange} />
				<section aria-label="Waves" className="grid gap-4">
					{waves.map((wave, i) => (
						<WaveCard
							count={waves.length}
							index={i}
							key={wave.id}
							onChange={(next) =>
								setWaves(waves.map((w) => (w.id === wave.id ? next : w)))
							}
							onDuplicate={() =>
								setWaves(insertAfter(waves, i, withNewIds(wave)))
							}
							onMove={(to) => setWaves(moveItem(waves, i, to))}
							onRemove={() => setWaves(waves.filter((w) => w.id !== wave.id))}
							wave={wave}
						/>
					))}
					<Button
						className="justify-self-start"
						onClick={() => setWaves([...waves, newWave()])}
						variant="outline"
					>
						<PlusIcon data-icon="inline-start" />
						Add wave
					</Button>
				</section>
				<SupportCard
					entries={mission.missions}
					onChange={(missions) => onChange({ ...mission, missions })}
				/>
			</div>
			<aside className="min-w-0 lg:sticky lg:top-20">
				<ChecksPanel mission={mission} />
			</aside>
		</div>
	);
}

/** Delete in two steps, so one stray click loses nothing. */
function DeleteDraft({ onDelete }: { onDelete: () => void }) {
	const [asking, setAsking] = useState(false);
	if (!asking) {
		return (
			<Button onClick={() => setAsking(true)} size="sm" variant="ghost">
				<Trash2Icon data-icon="inline-start" />
				Delete
			</Button>
		);
	}
	return (
		<>
			<Button onClick={onDelete} size="sm" variant="destructive">
				Delete this draft
			</Button>
			<Button onClick={() => setAsking(false)} size="sm" variant="ghost">
				Keep it
			</Button>
		</>
	);
}

const draftLabel = (draft: Draft) =>
	`${draft.mission.name.trim() || "Untitled"} (${draft.mission.map || "no map"})`;

export function MissionMaker() {
	const [drafts, setDrafts] = useState<Draft[] | null>(null);
	const [activeId, setActiveId] = useState("");
	const [importing, setImporting] = useState(false);
	const [saved, setSaved] = useState(true);

	const commit = (next: Draft[], nextActive: string) => {
		setDrafts(next);
		setActiveId(nextActive);
		setSaved(saveDrafts(next));
		saveActiveId(nextActive);
	};

	useEffect(() => {
		const stored = loadDrafts();
		const list = stored.length > 0 ? stored : [newDraft()];
		const remembered = loadActiveId();
		const first = list.find((d) => d.id === remembered) ?? list[0];
		setDrafts(list);
		setActiveId(first?.id ?? "");
	}, []);

	const active = drafts?.find((d) => d.id === activeId);
	if (!(drafts && active)) {
		return (
			<p className="flex items-center gap-2 py-10 text-muted-foreground text-sm">
				<Loader2Icon className="size-4 animate-spin" />
				Opening your drafts…
			</p>
		);
	}

	const select = (id: string) => {
		setActiveId(id);
		saveActiveId(id);
	};
	const add = (mission?: Mission) => {
		const draft = newDraft(mission);
		setImporting(false);
		commit([draft, ...drafts], draft.id);
	};
	const update = (mission: Mission) =>
		commit(
			drafts.map((d) =>
				d.id === active.id ? { ...d, mission, updatedAt: Date.now() } : d
			),
			active.id
		);
	const remove = () => {
		const rest = drafts.filter((d) => d.id !== active.id);
		const list = rest.length > 0 ? rest : [newDraft()];
		// biome-ignore lint/suspicious/noUnnecessaryConditions: list is never empty, but its index type allows undefined
		commit(list, list[0]?.id ?? "");
	};

	return (
		<div className="grid gap-6">
			<div className="grid gap-3">
				<div className="flex flex-wrap items-center gap-2">
					<OptionSelect
						aria-label="Draft"
						className="w-full sm:w-72"
						onValueChange={select}
						options={drafts.map((d) => ({ label: draftLabel(d), value: d.id }))}
						value={active.id}
					/>
					<Button onClick={() => add()} size="sm" variant="outline">
						<PlusIcon data-icon="inline-start" />
						New
					</Button>
					<Button
						onClick={() =>
							add({
								...withNewIds(active.mission),
								name: `${active.mission.name} copy`,
							})
						}
						size="sm"
						variant="outline"
					>
						<CopyPlusIcon data-icon="inline-start" />
						Duplicate
					</Button>
					<Button
						aria-expanded={importing}
						onClick={() => setImporting((open) => !open)}
						size="sm"
						variant={importing ? "secondary" : "outline"}
					>
						<FileUpIcon data-icon="inline-start" />
						Import .pop
					</Button>
					<DeleteDraft key={active.id} onDelete={remove} />
				</div>
				<p className="text-muted-foreground text-xs">
					{saved
						? "Drafts save in this browser as you type. To move one to another device, take its .pop file."
						: "This browser is not keeping drafts (private window or full storage). Download the .pop file before you leave."}
				</p>
				{importing ? (
					<ImportPanel map={active.mission.map} onImport={add} />
				) : null}
			</div>
			<MissionEditor
				key={active.id}
				mission={active.mission}
				onChange={update}
			/>
		</div>
	);
}
