/**
 * Who is on a play streak, for the fire on avatars (avatar-fire.tsx). One small
 * list for the whole page (`GET /api/social/streaks`), read when the first
 * avatar shows and again once it is old and another avatar mounts: no request
 * per avatar, and no timer.
 */
import type { PlayStreaks } from "@hype/contracts/social";
import { useSyncExternalStore } from "react";

import { api } from "@/lib/api-client";

const FRESH_MS = 10 * 60_000;
/** After a failed read: the avatars stay as they are until the next try. */
const RETRY_MS = 60_000;

let streaks: PlayStreaks["streaks"] = {};
let nextRead = 0;
const listeners = new Set<() => void>();

async function refresh() {
	if (Date.now() < nextRead) {
		return;
	}
	nextRead = Date.now() + RETRY_MS;
	try {
		({ streaks } = await api.get<PlayStreaks>("/api/social/streaks"));
		nextRead = Date.now() + FRESH_MS;
		for (const listener of listeners) {
			listener();
		}
	} catch {
		// Decoration only: no fire until the next try, and no message.
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	refresh();
	return () => {
		listeners.delete(listener);
	};
}

const none = () => 0;

/** Days in a row of a player; 0 for no streak, and on the server. */
export function usePlayStreak(steamId: string | null | undefined): number {
	return useSyncExternalStore(
		subscribe,
		() => (steamId ? (streaks[steamId] ?? 0) : 0),
		none
	);
}
