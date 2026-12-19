"use client";

import { useSyncExternalStore } from "react";

import { useLook } from "@/hooks/use-look";
import { usePrefersReducedMotion } from "@/hooks/use-seasonal-theme";

/** The music switch, per device: "on", "off", or unset for the default. */
export const MUSIC_STORAGE_KEY = "titan-music";

/** Marks the music toggles: a press on one turns music on or off itself. */
export const MUSIC_TOGGLE_ATTR = "data-music-toggle";

/**
 * Whether the Christmas music should play. A choice the viewer made wins;
 * with none, it is on, except with the quiet look or reduced motion, which
 * ask for a calmer site.
 */
export function musicWanted(
	saved: string | null,
	calm: { quiet: boolean; reducedMotion: boolean }
): boolean {
	if (saved === "on") {
		return true;
	}
	if (saved === "off") {
		return false;
	}
	return !(calm.quiet || calm.reducedMotion);
}

const listeners = new Set<() => void>();
/** The choice for this page when storage is blocked. */
let memory: string | null = null;

function subscribe(listener: () => void) {
	listeners.add(listener);
	const onStorage = (event: StorageEvent) => {
		if (event.key === MUSIC_STORAGE_KEY) {
			listener();
		}
	};
	window.addEventListener("storage", onStorage);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", onStorage);
	};
}

function readSaved(): string | null {
	try {
		return localStorage.getItem(MUSIC_STORAGE_KEY);
	} catch {
		return null;
	}
}

export function setMusicEnabled(enabled: boolean) {
	try {
		localStorage.setItem(MUSIC_STORAGE_KEY, enabled ? "on" : "off");
	} catch {
		// Storage blocked: the switch still works until the page reloads.
		memory = enabled ? "on" : "off";
	}
	for (const listener of listeners) {
		listener();
	}
}

/** The viewer's music switch, and a setter that saves it on this device. */
export function useMusicSetting(): [boolean, (enabled: boolean) => void] {
	const saved = useSyncExternalStore(
		subscribe,
		() => readSaved() ?? memory,
		() => "off"
	);
	const { look } = useLook();
	const reducedMotion = usePrefersReducedMotion();
	return [
		musicWanted(saved, { quiet: look.quiet, reducedMotion }),
		setMusicEnabled,
	];
}
