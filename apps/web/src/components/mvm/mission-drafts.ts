"use client";

// The Mission Maker's drafts (#919), kept in this browser like the HUD
// builder's layout: every change is saved at once, so a reload or a closed
// tab loses nothing. Saving to the titan.tf account comes with the missions
// API; until then a draft moves between devices as its .pop file.

import { type Mission, newId, newMission } from "@/lib/mvm/mission";

export interface Draft {
	id: string;
	mission: Mission;
	updatedAt: number;
}

const KEY = "titan:mvm-mission-drafts";
const ACTIVE_KEY = "titan:mvm-mission-active";

/** Enough of a mission's shape to trust a stored draft. */
function isDraft(value: unknown): value is Draft {
	if (!value || typeof value !== "object") {
		return false;
	}
	const draft = value as Partial<Draft>;
	const mission = draft.mission as Partial<Mission> | undefined;
	return (
		typeof draft.id === "string" &&
		typeof draft.updatedAt === "number" &&
		mission?.schema === 1 &&
		typeof mission.name === "string" &&
		Array.isArray(mission.waves) &&
		Array.isArray(mission.missions)
	);
}

/** The stored drafts, newest first. */
export function loadDrafts(): Draft[] {
	try {
		const parsed: unknown = JSON.parse(
			window.localStorage.getItem(KEY) ?? "[]"
		);
		return Array.isArray(parsed)
			? parsed.filter(isDraft).sort((a, b) => b.updatedAt - a.updatedAt)
			: [];
	} catch {
		return [];
	}
}

/** Saves every draft; false when the browser keeps nothing (private window, full storage). */
export function saveDrafts(drafts: readonly Draft[]): boolean {
	try {
		window.localStorage.setItem(KEY, JSON.stringify(drafts));
		return true;
	} catch {
		return false;
	}
}

export function loadActiveId(): string | null {
	try {
		return window.localStorage.getItem(ACTIVE_KEY);
	} catch {
		return null;
	}
}

export function saveActiveId(id: string): void {
	try {
		window.localStorage.setItem(ACTIVE_KEY, id);
	} catch {
		// Nothing kept: the newest draft opens next time.
	}
}

export const newDraft = (mission: Mission = newMission()): Draft => ({
	id: newId(),
	mission,
	updatedAt: Date.now(),
});
