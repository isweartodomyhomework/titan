// Scheduled Legends raids per server (#383). Staff schedule a raid as an
// approved event tagged `raid` with a Titan server set (the event editor's
// "Legends raid" switch; an admin's weekly series makes a standing schedule).
// `GET /api/game/v1/legends` answers the raids running now or starting within
// 7 days as `raids`: every raid of the server asking (`here`), where
// titan-legends keeps a legend out from start to end (raids.sp), then the
// other servers' for the in-game `!raids` list (with a connect box). The
// website's raids page lists them all (`GET /api/events/raids` `scheduled`).
// A raid's boost is the event's own boost rows (services/game/economy/boosts.ts:
// in force on that server while the event runs): a "Raid Hour" is a short
// event, a "Raid Day" a 24 h one.
//
// `Event.serverIp` names a server by its "host:port", or by its bare host when
// no other registry server has that host (as for the Event host role, #836).
// A raid on an address that is no Titan server is left out.
import { EventModel, GameServerModel } from "@hype/db";
import { LEGEND_RAIDS_MAX, type LegendRaidGame } from "@hype/game-contract";

import { VISIBLE } from "../events/access";
import { RAID_TAG_RE } from "../events/raid-tag";
import { DAY_MS, effectiveEnd } from "../events/schedule";
import { logGameError } from "../game/core/log";
import { liveHostnames } from "../servers/live-names";
import { hostOf } from "../servers/sponsored/lookup";

/** Raids this far ahead are listed. */
export const RAIDS_AHEAD_MS = 7 * DAY_MS;
/** Every server polls each minute: the shared part is read at most this often. */
const RAIDS_CACHE_MS = 30_000;

export interface RaidEventRow {
	_id: unknown;
	endAt?: Date | null;
	serverIp: string;
	startAt: Date;
	title: string;
}

export interface RaidServerRow {
	address: string;
	/** Its hostname from the last live report, "" when none. */
	name: string;
}

/** A raid with the registry address of its server. */
export interface ScheduledRaid {
	address: string;
	endsAt: number;
	id: string;
	server: string;
	startsAt: number;
	title: string;
}

interface RegistryRow {
	_id: unknown;
	address: string;
}

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

/** The registry server `serverIp` names: its address, or the only one on that bare host. */
export function raidServerOf(
	serverIp: string,
	servers: readonly RaidServerRow[]
): RaidServerRow | null {
	const ip = serverIp.trim();
	const exact = servers.find((s) => s.address === ip);
	if (exact) {
		return exact;
	}
	if (ip.includes(":")) {
		return null;
	}
	const onHost = servers.filter((s) => hostOf(s.address) === ip);
	return onHost.length === 1 ? (onHost[0] ?? null) : null;
}

/** The raids of `events` on Titan servers that have not ended, soonest first. */
export function scheduledRaids(
	events: readonly RaidEventRow[],
	servers: readonly RaidServerRow[],
	now: Date
): ScheduledRaid[] {
	return events
		.filter((e) => Boolean(e.endAt))
		.filter((e) => effectiveEnd(e).getTime() > now.getTime())
		.flatMap((e): ScheduledRaid[] => {
			const server = raidServerOf(e.serverIp, servers);
			if (!server) {
				return [];
			}
			return [
				{
					address: server.address,
					endsAt: unix(effectiveEnd(e)),
					id: String(e._id),
					server: server.name || server.address,
					startsAt: unix(e.startAt),
					title: e.title,
				},
			];
		})
		.sort((a, b) => a.startsAt - b.startsAt || a.id.localeCompare(b.id));
}

/** The list for the server at `address`: its own raids first in, then others', soonest first. */
export function raidsForServer(
	raids: readonly ScheduledRaid[],
	address: string
): LegendRaidGame[] {
	const mine = raids.filter((r) => r.address === address);
	const others = raids.filter((r) => r.address !== address);
	return [...mine, ...others]
		.slice(0, LEGEND_RAIDS_MAX)
		.sort((a, b) => a.startsAt - b.startsAt || a.id.localeCompare(b.id))
		.map((raid) => ({ ...raid, here: raid.address === address }));
}

async function loadRaids(now: Date): Promise<ScheduledRaid[]> {
	const [events, registry, hostnames] = await Promise.all([
		EventModel.find(
			{
				...VISIBLE,
				// An all-day event (endAt == startAt) runs 24 h from its start.
				$or: [
					{ endAt: { $gt: now } },
					{ startAt: { $gt: new Date(now.getTime() - DAY_MS) } },
				],
				serverIp: { $ne: "" },
				startAt: { $lte: new Date(now.getTime() + RAIDS_AHEAD_MS) },
				tags: { $regex: RAID_TAG_RE },
			},
			{ endAt: 1, serverIp: 1, startAt: 1, title: 1 }
		)
			.sort({ startAt: 1, _id: 1 })
			.limit(100)
			.lean<RaidEventRow[]>(),
		GameServerModel.find({}, { address: 1 }).lean<RegistryRow[]>(),
		liveHostnames(),
	]);
	const servers = registry.map((s) => ({
		address: s.address,
		name: hostnames.get(String(s._id)) ?? "",
	}));
	return scheduledRaids(events, servers, now);
}

let cache: { at: number; raids: ScheduledRaid[] } | null = null;

/** Every scheduled raid not ended at `now`, soonest first (read at most every 30 s). */
export async function openRaids(
	now: Date = new Date()
): Promise<ScheduledRaid[]> {
	if (!cache || now.getTime() - cache.at > RAIDS_CACHE_MS) {
		cache = { at: now.getTime(), raids: await loadRaids(now) };
	}
	const t = now.getTime();
	return cache.raids.filter((r) => r.endsAt * 1000 > t);
}

/**
 * The `raids` of `GET /legends` for the server at `address`. A failed read
 * answers none (the legends poll goes on) and is logged.
 */
export async function raidScheduleFor(
	address: string,
	now: Date = new Date()
): Promise<LegendRaidGame[]> {
	try {
		return raidsForServer(await openRaids(now), address);
	} catch (error) {
		logGameError("[legends] raid schedule read failed", error);
		return [];
	}
}
