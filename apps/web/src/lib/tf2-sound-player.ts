/**
 * Plays the Team Fortress 2 sounds of the site's games (lib/tf2-sounds.ts).
 * Every one follows the same rules as the small made-up sounds in lib/sfx.ts
 * and shares their audio output:
 *
 *   - the sound setting (lib/sfx-mute.ts) turns them off, also while one plays;
 *   - nothing plays before the visitor has clicked or pressed a key here;
 *   - a hidden tab is silent, and hiding the tab stops what plays;
 *   - a sound that comes in too late for its moment is left out;
 *   - a sound that cannot be loaded is simply not heard.
 *
 * Safe to import on the server: nothing touches `window` until a sound plays.
 */
import { isSfxMuted, subscribeSfxMuted } from "./sfx-mute";
import { getAudio } from "./sfx-synth";
import { TF2_SOUND_VOLUMES, type Tf2Sound, tf2SoundUrl } from "./tf2-sounds";

/** A one-shot that is not loaded by then no longer fits what is on screen. */
const LATE_MS = 600;
const FADE_S = 0.12;

interface Playing {
	gain: GainNode;
	node: AudioBufferSourceNode;
}

const loads = new Map<Tf2Sound, Promise<AudioBuffer | null>>();
const playing = new Set<Playing>();
let watching = false;

/** Stops a sound: with a short fade, so it does not click. */
function stop(entry: Playing, ctx: AudioContext) {
	if (!playing.delete(entry)) {
		return;
	}
	const { gain, node } = entry;
	try {
		const now = ctx.currentTime;
		gain.gain.setValueAtTime(gain.gain.value, now);
		gain.gain.linearRampToValueAtTime(0, now + FADE_S);
		node.stop(now + FADE_S);
	} catch {
		// It had ended by itself.
	}
}

function watch(ctx: AudioContext) {
	if (watching) {
		return;
	}
	watching = true;
	const stopAllIf = (quiet: boolean) => {
		for (const entry of quiet ? [...playing] : []) {
			stop(entry, ctx);
		}
	};
	document.addEventListener("visibilitychange", () =>
		stopAllIf(document.hidden)
	);
	subscribeSfxMuted(() => stopAllIf(isSfxMuted()));
}

/** Whether a sound may play now: wanted, seen, and after a click. */
function allowed(): boolean {
	if (typeof document === "undefined" || document.hidden || isSfxMuted()) {
		return false;
	}
	return navigator.userActivation?.hasBeenActive ?? true;
}

function load(name: Tf2Sound, ctx: AudioContext): Promise<AudioBuffer | null> {
	const known = loads.get(name);
	if (known) {
		return known;
	}
	const loading = (async () => {
		try {
			const response = await fetch(tf2SoundUrl(name));
			if (response.ok) {
				return await ctx.decodeAudioData(await response.arrayBuffer());
			}
			if (response.status === 404) {
				return null;
			}
		} catch {
			// Offline, or a file the browser cannot read.
		}
		// It may work the next time it is wanted.
		loads.delete(name);
		return null;
	})();
	loads.set(name, loading);
	return loading;
}

/** Loads sounds ahead, so the first one is on time. Call it from a click. */
export function warmTf2Sounds(names: readonly Tf2Sound[]): void {
	const audio = allowed() ? getAudio() : null;
	if (audio) {
		for (const name of names) {
			load(name, audio.ctx);
		}
	}
}

/**
 * Plays one sound and gives back the way to stop it. `loop` repeats it until
 * then; `volume` scales it (default 1). Never throws.
 */
export function playTf2Sound(
	name: Tf2Sound,
	{ loop = false, volume = 1 }: { loop?: boolean; volume?: number } = {}
): () => void {
	const audio = allowed() ? getAudio() : null;
	if (!audio) {
		return () => undefined;
	}
	const { bus, ctx } = audio;
	const asked = Date.now();
	let stopped = false;
	let entry: Playing | null = null;

	const start = async () => {
		const buffer = await load(name, ctx);
		if (ctx.state === "suspended") {
			await ctx.resume();
		}
		const late = !loop && Date.now() - asked > LATE_MS;
		if (!buffer || stopped || late || !allowed()) {
			return;
		}
		const gain = ctx.createGain();
		gain.gain.value = TF2_SOUND_VOLUMES[name] * volume;
		gain.connect(bus);
		const node = ctx.createBufferSource();
		node.buffer = buffer;
		node.loop = loop;
		node.connect(gain);
		const mine: Playing = { gain, node };
		node.onended = () => {
			playing.delete(mine);
			gain.disconnect();
		};
		node.start();
		playing.add(mine);
		entry = mine;
		watch(ctx);
	};
	start().catch(() => undefined);

	return () => {
		stopped = true;
		if (entry) {
			stop(entry, ctx);
		}
	};
}
