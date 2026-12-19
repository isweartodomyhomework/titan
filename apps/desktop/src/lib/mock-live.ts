// Browser mock of `live_events` (src-tauri/src/live_events.rs). Shaped like
// the live feeds on 19 Dec 2026 (/api/legends, /api/events/raids,
// /api/challenges/community) after the launcher maps them. No pictures: the
// mock makes no requests to titan.tf or Steam. The `live-none` scenario is a
// day with nothing running, so the row hides.
import type { LiveEvents } from "./live-events";

const HOUR = 3_600_000;
const inHours = (hours: number) =>
	new Date(Date.now() + hours * HOUR).toISOString();
const today = new Date().toISOString().slice(0, 10);

export const mockLiveEvents: LiveEvents = {
	goal: {
		avatars: [],
		expiresAt: inHours(86),
		goal: 100_000_000,
		name: "Damage Tanks",
		participants: 57,
		percent: 20.56,
		progress: 20_561_862,
	},
	legend: {
		art: null,
		health: 1_181_306,
		maxHealth: 5_000_000,
		name: "Jun",
		numeral: "I",
		phaseLabel: "Last stand",
	},
	raid: {
		day: today,
		gamemode: "x1000",
		startedAt: `${today}T00:01:00.000Z`,
	},
};

export const noLiveEvents: LiveEvents = {
	goal: null,
	legend: null,
	raid: null,
};
