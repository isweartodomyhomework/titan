"use client";

import { Button } from "@hype/ui/components/button";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import { type CSSProperties, useSyncExternalStore } from "react";

import { SettingRow } from "@/components/core/setting-controls";
import { FOCUS, ICON_BOX } from "@/components/site/nav-row";
import { useSeason } from "@/hooks/use-seasonal-theme";
import { MUSIC_TOGGLE_ATTR, useMusicSetting } from "./music-setting";
import {
	musicHosted,
	pauseMusic,
	playMusic,
	subscribeMusicHost,
} from "./player";

const TOGGLE = { [MUSIC_TOGGLE_ATTR]: "" };

/** The note's stroke: heavier than lucide's, with plain joins */
const NOTE_STROKE = {
	fill: "none",
	stroke: "currentColor",
	strokeLinecap: "round",
	strokeWidth: 2.4,
} as const;

/** A music note, struck through while the music is off */
function MusicNoteIcon({ className, on }: { className?: string; on: boolean }) {
	return (
		<svg aria-hidden="true" className={className} viewBox="0 0 24 24">
			<path {...NOTE_STROKE} d="M9.5 17.5 V5.5 L19 3.5 V15.5" />
			<ellipse cx="7" cy="17.6" fill="currentColor" rx="3" ry="2.4" />
			<ellipse cx="16.5" cy="15.6" fill="currentColor" rx="3" ry="2.4" />
			{on ? null : <path {...NOTE_STROKE} d="M4 4 L20 20" />}
		</svg>
	);
}

/** The switch while the Christmas season is on, else null. Turning it on
    plays at once: the press itself lets the page make sound. */
function useMusicToggle() {
	const season = useSeason();
	const [on, setOn] = useMusicSetting();
	const hosted = useSyncExternalStore(
		subscribeMusicHost,
		musicHosted,
		() => false
	);
	if (season !== "christmas" || !hosted) {
		return null;
	}
	const set = (next: boolean) => {
		setOn(next);
		if (next) {
			playMusic();
		} else {
			pauseMusic();
		}
	};
	return { on, set, title: on ? "Turn music off" : "Turn music on" };
}

/** The labels fade in with the rail's last rows (as in app-sidebar). */
const LATE = { "--i": 6 } as CSSProperties;

/** Desktop rail: a row above "Keep menu open". */
export function MusicRailButton() {
	const toggle = useMusicToggle();
	if (!toggle) {
		return null;
	}
	return (
		<button
			{...TOGGLE}
			aria-pressed={toggle.on}
			className={cn(
				"rail-row mb-1 h-10 text-[15px] text-muted-foreground hover:text-foreground",
				FOCUS
			)}
			onClick={() => toggle.set(!toggle.on)}
			title={toggle.title}
			type="button"
		>
			<span className={ICON_BOX}>
				<MusicNoteIcon className="size-5" on={toggle.on} />
			</span>
			<span className="rail-label" style={LATE}>
				Christmas music
			</span>
		</button>
	);
}

/** Phone menu: an icon button in the top row, beside Close. */
export function MusicMenuButton() {
	const toggle = useMusicToggle();
	if (!toggle) {
		return null;
	}
	return (
		<Button
			{...TOGGLE}
			aria-label="Christmas music"
			aria-pressed={toggle.on}
			onClick={() => toggle.set(!toggle.on)}
			size="icon"
			title={toggle.title}
			variant="ghost"
		>
			<MusicNoteIcon className="size-5" on={toggle.on} />
		</Button>
	);
}

/** Settings > Customization: the music switch, while the season is on. */
export function MusicSettingRow() {
	const toggle = useMusicToggle();
	if (!toggle) {
		return null;
	}
	return (
		<SettingRow
			description="Carols played softly by the site itself from 1 December to 15 January, starting on your first click or tap. Off by default with the quiet look or reduced motion. Saved on this device."
			label="Christmas music"
		>
			<Switch
				{...TOGGLE}
				aria-label="Christmas music"
				checked={toggle.on}
				onCheckedChange={toggle.set}
			/>
		</SettingRow>
	);
}
