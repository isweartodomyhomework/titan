// What is live on titan.tf for the Home page (#892, #944): `live_events`
// (src-tauri/src/live_events.rs) reads the one feed the site's Play page
// reads too (GET /api/play/live). Each part is null while its event is not
// running, so its card hides; the row hides when all three are null. Pure, so
// the cards and the tests share the rules, which follow the site's
// (apps/web/src/components/servers/play/live-now-model.ts).
import { formatNumber } from "./format";
import { bestServer } from "./home";
import type { FavoriteServer, Server } from "./types";

export interface LiveLegend {
	/** Its picture (https), else null. */
	art: string | null;
	/** Its TF2 class ("pyro"), for the class picture when it has no art. */
	className: string | null;
	health: number;
	maxHealth: number;
	name: string;
	/** "IV" in "Legend IV". */
	numeral: string | null;
	/** The fight's phase when it has a name, e.g. "Armour". */
	phaseLabel: string | null;
}

/** The legend after the awake one and when it wakes. */
export interface LiveNext {
	name: string;
	numeral: string | null;
	wakesAt: string;
}

export interface LiveRaid {
	/** When it ends: the next raid starts at 00:01 UTC the day after. */
	endsAt: string | null;
	gamemode: string;
	/** Gems and XP on its servers, times this (the "2X" chip). */
	multiplier: number | null;
	/** Its servers that are up now, by the feed. */
	servers: number;
}

export interface LiveGoal {
	/** The top contributors' pictures, at most three. */
	avatars: string[];
	expiresAt: string | null;
	goal: number;
	name: string;
	participants: number;
	percent: number;
	progress: number;
	/** What everyone who helps gets once the goal is met. */
	reward: string | null;
}

export interface LiveEvents {
	goal: LiveGoal | null;
	legend: LiveLegend | null;
	next: LiveNext | null;
	raid: LiveRaid | null;
}

export interface LiveCommands {
	live_events: { args: undefined; result: LiveEvents };
}

/** The site page each card opens. */
export const LIVE_PATHS = {
	goal: "/challenges",
	legend: "/return-of-the-legends",
	raid: "/servers",
} as const;

/** How many cards the row shows: 0 hides it. */
export function liveCount(events: LiveEvents | null | undefined): number {
	if (!events) {
		return 0;
	}
	return [events.legend, events.raid, events.goal].filter(Boolean).length;
}

/** The goal's share done, 0-100 to one decimal, as under its bar. */
export function goalShown(percent: number): number {
	const clamped = Math.min(100, Math.max(0, percent));
	return Math.round(clamped * 10) / 10;
}

/**
 * Time left in plain words: "3 d 14 h", "14 h 39 min", "5 min". Null once it
 * has passed or is unknown, so the line leaves it out (never "soon").
 */
export function timeLeft(
	iso: string | null,
	now: number = Date.now()
): string | null {
	if (!iso) {
		return null;
	}
	const ms = Date.parse(iso) - now;
	if (!Number.isFinite(ms) || ms <= 0) {
		return null;
	}
	const minutes = Math.ceil(ms / 60_000);
	const days = Math.floor(minutes / 1440);
	const hours = Math.floor((minutes % 1440) / 60);
	const mins = minutes % 60;
	if (days > 0) {
		return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
	}
	if (hours > 0) {
		return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
	}
	return `${mins} min`;
}

/** "57 players", "1 server", as on the site (`countLabel`). */
export const countLabel = (count: number, one: string) =>
	`${formatNumber(count)} ${count === 1 ? one : `${one}s`}`;

/** Parts of a meta line, the missing ones left out, joined by a dot. */
export const metaLine = (parts: readonly (string | null)[]): string =>
	parts.filter((part): part is string => Boolean(part)).join(" · ");

/** "ends in 14 h 39 min", or null when the time is unknown or passed. */
export function endsLine(iso: string | null, now: number): string | null {
	const left = timeLeft(iso, now);
	return left ? `ends in ${left}` : null;
}

/** "Next legend in 2 h 10 min", or null. */
export function nextLine(next: LiveNext | null, now: number): string | null {
	const left = next ? timeLeft(next.wakesAt, now) : null;
	return left ? `Next legend in ${left}` : null;
}

const isUp = (server: Server) => server.live && server.state !== null;

/** Robot servers, where legends spawn (titan-legends.sp: mvm_ maps). */
function isLegendServer(server: Server): boolean {
	return isUp(server) && (server.state?.map ?? "").startsWith("mvm_");
}

/**
 * The best server to fight the legend on, picked like the launcher's "Join
 * best server" (the most players with a free seat, a favourite winning a
 * tie). Null hides Join.
 */
export function legendJoinServer(
	servers: readonly Server[],
	favorites: readonly FavoriteServer[]
): Server | null {
	return bestServer(servers.filter(isLegendServer), favorites);
}

/** The servers that are up and running today's daily raid. */
export const raidServers = (servers: readonly Server[]): Server[] =>
	servers.filter((server) => isUp(server) && Boolean(server.dailyRaid));

/**
 * "2X gems and XP on 5 servers · ends in 14 h 39 min": the raid's servers
 * that are up when the launcher knows them, else the feed's count; the
 * missing parts left out.
 */
export function raidMeta(
	raid: LiveRaid,
	upServers: number,
	now: number
): string {
	const servers = upServers > 0 ? upServers : raid.servers;
	const bonus = raid.multiplier ? `${raid.multiplier}X gems and XP` : null;
	const on = servers > 0 ? countLabel(servers, "server") : null;
	let first: string | null = bonus;
	if (bonus && on) {
		first = `${bonus} on ${on}`;
	} else if (on) {
		first = `On ${on}`;
	}
	return metaLine([first, endsLine(raid.endsAt, now)]);
}
