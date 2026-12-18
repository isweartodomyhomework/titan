import { useSyncExternalStore } from "react";

/**
 * Real A2S pings the Titan launcher measures from the player's PC and hands
 * to this site when it shows it in its own window (#942). A browser cannot
 * send A2S queries, so outside the launcher this is always null.
 *
 * The launcher (`apps/desktop/src-tauri/src/ping.rs`) sets the global below
 * and fires the event about every 30 s while its window shows, and again
 * after each page load.
 */
export interface LauncherPings {
	/** When the launcher measured them, in epoch milliseconds. */
	at: number;
	/** Server `address` from /api/servers to its round trip in ms, or null when it did not answer. */
	servers: Readonly<Record<string, number | null>>;
}

export const LAUNCHER_PINGS_EVENT = "titan:launcher-pings";

declare global {
	interface Window {
		__titanLauncherPings?: unknown;
	}
}

const isMs = (v: unknown): v is number | null =>
	v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0);

/** The launcher's object when it has the right shape, else null. */
export function parseLauncherPings(value: unknown): LauncherPings | null {
	if (typeof value !== "object" || value === null) {
		return null;
	}
	const { at, servers } = value as { at?: unknown; servers?: unknown };
	if (typeof at !== "number" || typeof servers !== "object" || !servers) {
		return null;
	}
	const out: Record<string, number | null> = {};
	for (const [address, ms] of Object.entries(servers)) {
		if (isMs(ms)) {
			out[address] = ms === null ? null : Math.round(ms);
		}
	}
	return { at, servers: out };
}

let raw: unknown;
let parsed: LauncherPings | null = null;

function read(): LauncherPings | null {
	if (typeof window === "undefined") {
		return null;
	}
	const next = window.__titanLauncherPings;
	if (next !== raw) {
		raw = next;
		parsed = parseLauncherPings(next);
	}
	return parsed;
}

function subscribe(onChange: () => void) {
	window.addEventListener(LAUNCHER_PINGS_EVENT, onChange);
	return () => window.removeEventListener(LAUNCHER_PINGS_EVENT, onChange);
}

const onServer = () => null;

/** The launcher's latest pings, or null in a normal browser. */
export const useLauncherPings = (): LauncherPings | null =>
	useSyncExternalStore(subscribe, read, onServer);
