"use client";

import { useEffect } from "react";

import { useSeason } from "@/hooks/use-seasonal-theme";
import { MUSIC_TOGGLE_ATTR, useMusicSetting } from "./music-setting";
import {
	hostMusic,
	musicRunning,
	musicStarted,
	pauseMusic,
	playMusic,
} from "./player";

/** Presses that let a page make sound (a browser's "user activation"). */
const WAKE_EVENTS = ["pointerup", "touchend", "keydown", "click"] as const;

/**
 * The Christmas medley for every page of the site, while the season is on
 * and the viewer has not turned it off. It never starts on load: it waits for
 * the first click, tap or key press, then fades in. It sits in the site
 * layout, which stays put across page changes, and the player itself lives
 * outside React (./player), so moving between pages never restarts it.
 */
export function SeasonalMusic() {
	const season = useSeason();
	const [enabled] = useMusicSetting();
	const active = season === "christmas" && enabled;

	useEffect(() => {
		if (!active) {
			pauseMusic();
			return;
		}
		if (musicStarted()) {
			// Started earlier in this tab (the page had a press already)
			playMusic();
			return;
		}
		// Every press tries until the audio runs: a key such as Escape does not
		// count as a press to the browser, and the next one will.
		const wake = (event: Event) => {
			const { target } = event;
			const onToggle =
				target instanceof Element && target.closest(`[${MUSIC_TOGGLE_ATTR}]`);
			if (!(onToggle || musicRunning())) {
				playMusic();
			}
		};
		for (const type of WAKE_EVENTS) {
			window.addEventListener(type, wake, true);
		}
		return () => {
			for (const type of WAKE_EVENTS) {
				window.removeEventListener(type, wake, true);
			}
		};
	}, [active]);

	// Leaving the site's pages (for the admin area, say) lets the music rest.
	useEffect(() => {
		const unhost = hostMusic();
		return () => {
			unhost();
			pauseMusic();
		};
	}, []);

	return null;
}
