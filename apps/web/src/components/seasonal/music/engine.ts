/* The Christmas medley's engine, fetched only the first time music starts.
   It plays the carols on its own synth (./kit), scheduling a little ahead of
   the clock, fades in and out, and rests while the tab is hidden. */

import { christmas } from "./christmas";
import { Kit } from "./kit";
import { mulberry32 } from "./rand";

/** Overall loudness: 30%, background for browsing the site */
export const MUSIC_VOLUME = 0.3;
const AHEAD = 1.2;
const TICK_MS = 200;

export function createMusic(ctx: AudioContext) {
	// Volume (on/off and hidden tab) -> a soft limiter -> speakers
	const level = ctx.createGain();
	level.gain.value = 0;
	const limit = ctx.createDynamicsCompressor();
	limit.threshold.value = -16;
	limit.knee.value = 10;
	limit.ratio.value = 4;
	limit.attack.value = 0.01;
	limit.release.value = 0.3;
	level.connect(limit).connect(ctx.destination);

	const kit = new Kit(
		ctx,
		level,
		mulberry32(Math.floor(Math.random() * 2 ** 31))
	);
	const piece = christmas(kit);
	kit.fade.gain.value = piece.level;

	let bar = 0;
	let next = ctx.currentTime + 0.05;
	let playing = false;
	let hidden = document.visibilityState === "hidden";

	const tick = () => {
		if (!playing || hidden) {
			return;
		}
		const now = ctx.currentTime;
		if (next < now - 0.2) {
			// The timer fell behind (a busy or throttled tab): pick up from now
			// rather than piling up bars in the past
			next = now + 0.05;
		}
		while (next < now + AHEAD) {
			piece.bar(bar, next);
			bar += 1;
			// Read after the bar is written: each carol keeps its own time
			next += (piece.beats * 60) / piece.bpm;
		}
	};

	const ramp = (to: number, secs: number) => {
		const now = ctx.currentTime;
		const g = level.gain;
		g.cancelScheduledValues(now);
		g.setValueAtTime(g.value, now);
		g.linearRampToValueAtTime(to, now + secs);
	};

	const resume = () => {
		if (ctx.state !== "running") {
			ctx.resume().catch(() => undefined);
		}
	};

	const suspendSoon = (ms: number, still: () => boolean) => {
		window.setTimeout(() => {
			if (still()) {
				ctx.suspend().catch(() => undefined);
			}
		}, ms);
	};

	const onVisibility = () => {
		hidden = document.visibilityState === "hidden";
		if (hidden) {
			ramp(0, 0.2);
			suspendSoon(260, () => hidden);
		} else if (playing) {
			resume();
			ramp(MUSIC_VOLUME, 1.2);
			tick();
		}
	};

	const timer = window.setInterval(tick, TICK_MS);
	document.addEventListener("visibilitychange", onVisibility);

	return {
		/** Turn the music on or off, with a fade either way */
		setPlaying(on: boolean) {
			if (on === playing) {
				return;
			}
			playing = on;
			if (on) {
				resume();
				// Pick up from now rather than racing through the silent gap
				next = Math.max(next, ctx.currentTime + 0.1);
				ramp(MUSIC_VOLUME, 2.5);
				tick();
			} else {
				ramp(0, 0.6);
				suspendSoon(800, () => !playing);
			}
		},
		dispose() {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", onVisibility);
			kit.disconnect();
			level.disconnect();
			limit.disconnect();
		},
	};
}

export type Music = ReturnType<typeof createMusic>;
