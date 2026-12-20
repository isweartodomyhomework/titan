// The badge window (#773) and the badges that open it meet here, so a level
// chip on every row can open the one window without loading its code. The
// window is mounted once (BadgeWindowHost, in the site's providers).

import type { BadgeFamily } from "./badge-window-model";

/** Whose badges, and what is known of them already (the rest is read). */
export interface BadgeWindowRequest {
	/** Career level since the last rebirth, as the chip showed it. */
	career?: number | null;
	family: BadgeFamily;
	name?: string | null;
	rebirths?: number | null;
	/** Level in the running season. */
	season?: number | null;
	/** The badge's owner; none for the viewer's own (the rebirth page). */
	steamId?: string | null;
}

type Listener = (request: BadgeWindowRequest) => void;
const listeners = new Set<Listener>();
let preload: (() => void) | null = null;

/** Opens the window; false when none is mounted (the desktop app). */
export function openBadgeWindow(request: BadgeWindowRequest): boolean {
	for (const listener of listeners) {
		listener(request);
	}
	return listeners.size > 0;
}

/** True once a window is mounted, so a badge can show it is pressable. */
export const badgeWindowReady = (): boolean => listeners.size > 0;

/** Starts the window's download (a badge was pointed at or focused). */
export function preloadBadgeWindow(): void {
	preload?.();
}

/** The mounted window listens here; the returned function stops it. */
export function onBadgeWindowOpen(
	listener: Listener,
	load: () => void
): () => void {
	listeners.add(listener);
	preload = load;
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			preload = null;
		}
	};
}
