/* The one music player for the whole tab. It lives outside React, so a page
   change (which may remount the parts that show the toggle) never restarts
   the medley: it keeps playing from where it is. The engine is its own chunk,
   fetched the first time music starts. */

import type { Music } from "./engine";

let ctx: AudioContext | null = null;
let loading: Promise<Music | null> | null = null;
/** What the page wants now; read again when the engine arrives */
let wanted = false;

function load(): Promise<Music | null> {
	if (!loading) {
		if (typeof window.AudioContext !== "function") {
			return Promise.resolve(null);
		}
		const audio = new AudioContext();
		ctx = audio;
		loading = import("./engine")
			.then(({ createMusic }) => createMusic(audio))
			.catch(() => {
				loading = null;
				return null;
			});
	}
	return loading;
}

/* Whether the page has music at all: SeasonalMusic is mounted. The launcher's
   shell leaves it out (the launcher keeps its own sound settings), and the
   toggles hide there too. */

let hosts = 0;
const hostListeners = new Set<() => void>();

/** Called by SeasonalMusic while it is mounted; returns the unmount. */
export function hostMusic() {
	hosts += 1;
	for (const listener of hostListeners) {
		listener();
	}
	return () => {
		hosts -= 1;
		for (const listener of hostListeners) {
			listener();
		}
	};
}

export function subscribeMusicHost(listener: () => void) {
	hostListeners.add(listener);
	return () => {
		hostListeners.delete(listener);
	};
}

export const musicHosted = () => hosts > 0;

/** Whether the player was started on this page (after a click or tap). */
export const musicStarted = () => ctx !== null;

/** Whether the audio is running (not waiting for a press, not resting). */
export const musicRunning = () => ctx?.state === "running";

/**
 * Plays the medley, fading in. Call it from a click, tap or key press: a
 * browser lets a page make sound only after one, and iOS only when the
 * audio is made or resumed inside it.
 */
export function playMusic() {
	wanted = true;
	const pending = load();
	if (ctx && ctx.state !== "running") {
		ctx.resume().catch(() => undefined);
	}
	pending.then((music) => music?.setPlaying(wanted));
}

/** Fades the medley out and lets the audio rest. */
export function pauseMusic() {
	wanted = false;
	loading?.then((music) => music?.setPlaying(false));
}
