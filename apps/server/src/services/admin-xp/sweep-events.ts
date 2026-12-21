// Admin XP for hosting events (#1164): an approved event that ended pays its
// host (staff only, the ledger decides) once it really ran with players: at
// least EVENT_MIN_PLAYERS humans other than the host were on its game server
// (game presences) between its start and its end. The server is the registry
// server at the event's address ("host:port", or a bare host only one server
// has, as for the event host title). Events without an end count one hour.
//
// A job (jobs/pkg-admin.ts) sweeps events that ended in the last
// EVENT_SWEEP_DAYS; an event already paid is skipped (ledger key
// `event:<eventId>:grant`). An event removed after it was paid keeps its XP:
// it happened.
import {
	AdminXpEventModel,
	EventModel,
	GamePresenceModel,
	GameServerModel,
	type mongoose,
} from "@hype/db";
import { isSteamId64 } from "@hype/db/lib/steamid";
import { effectiveEnd, HOUR_MS } from "../events/schedule";
import { hostOf } from "../servers/sponsored/lookup";
import { adminXpKey, grantAdminXpSafely } from "./ledger";

type ObjectId = mongoose.Types.ObjectId;

/** Humans besides the host who must have played for the event to count. */
export const EVENT_MIN_PLAYERS = 2;
/** How far back the sweep looks for ended events. */
export const EVENT_SWEEP_DAYS = 7;

const DAY_MS = 86_400_000;

interface EventRow {
	_id: ObjectId;
	endAt?: Date | null;
	hostId: ObjectId;
	hostSteamId?: string | null;
	serverIp: string;
	startAt: Date;
	title?: string | null;
}

interface ServerRow {
	_id: ObjectId;
	address: string;
	alias?: string | null;
}

/** The registry server per event address: "host:port" or a unique bare host. */
export async function serverByAddress(): Promise<Map<string, ServerRow>> {
	const servers = await GameServerModel.find({}, { address: 1, alias: 1 }).lean<
		ServerRow[]
	>();
	const byAddress = new Map<string, ServerRow>();
	const hosts = new Map<string, ServerRow | null>();
	for (const server of servers) {
		byAddress.set(server.address, server);
		const host = hostOf(server.address);
		hosts.set(host, hosts.has(host) ? null : server);
	}
	for (const [host, server] of hosts) {
		if (server && !byAddress.has(host)) {
			byAddress.set(host, server);
		}
	}
	return byAddress;
}

/** When an event counts as over: its end, at least an hour after its start. */
export function eventWindow(e: { endAt?: Date | null; startAt: Date }): {
	end: Date;
	start: Date;
} {
	const end = effectiveEnd(e).getTime();
	return {
		end: new Date(Math.max(end, e.startAt.getTime() + HOUR_MS)),
		start: e.startAt,
	};
}

/** Distinct humans other than `hostSteamId` on `serverId` during the window. */
export async function eventPlayers(
	serverId: ObjectId,
	window: { end: Date; start: Date },
	hostSteamId?: string | null
): Promise<number> {
	const steamIds: string[] = await GamePresenceModel.distinct("steamId", {
		$or: [
			{ endedAt: { $gte: window.start } },
			{ endedAt: null, lastSeenAt: { $gte: window.start } },
		],
		serverId,
		startedAt: { $lte: window.end },
	});
	return steamIds.filter((id) => isSteamId64(id) && id !== hostSteamId).length;
}

export interface EventSweepResult {
	checked: number;
	granted: number;
	tooFew: number;
}

/** Pay one ended event's host when enough players were on. */
async function payHost(
	event: EventRow,
	server: ServerRow
): Promise<"granted" | "too_few" | null> {
	const window = eventWindow(event);
	const players = await eventPlayers(server._id, window, event.hostSteamId);
	if (players < EVENT_MIN_PLAYERS) {
		return "too_few";
	}
	const grant = await grantAdminXpSafely({
		at: window.end,
		reason: `hosted event "${event.title || event._id}" (${players} players)`,
		source: "event",
		sourceId: String(event._id),
		userId: event.hostId,
		where: server.alias || server.address,
	});
	return grant?.status === "granted" ? "granted" : null;
}

/** Pay the hosts of events that ended recently and ran with players. */
export async function sweepEventHostXp(
	now = new Date()
): Promise<EventSweepResult> {
	const result: EventSweepResult = { checked: 0, granted: 0, tooFew: 0 };
	const since = new Date(now.getTime() - EVENT_SWEEP_DAYS * DAY_MS);
	const events = await EventModel.find(
		{
			$or: [
				{ endAt: { $gte: since, $lte: now } },
				{ endAt: null, startAt: { $gte: since, $lte: now } },
			],
			deleted: false,
			hostId: { $type: "objectId" },
			pending: false,
			serverIp: { $ne: "" },
		},
		{ endAt: 1, hostId: 1, hostSteamId: 1, serverIp: 1, startAt: 1, title: 1 }
	).lean<EventRow[]>();
	if (events.length === 0) {
		return result;
	}
	const paid = new Set(
		await AdminXpEventModel.distinct("key", {
			key: {
				$in: events.map((e) => adminXpKey("event", String(e._id), "grant")),
			},
		})
	);
	const servers = await serverByAddress();
	for (const event of events) {
		const server = servers.get(event.serverIp);
		const key = adminXpKey("event", String(event._id), "grant");
		if (!server || eventWindow(event).end > now || paid.has(key)) {
			continue;
		}
		result.checked += 1;
		// biome-ignore lint/performance/noAwaitInLoops: one event at a time, the ledger's daily cap counts earlier grants
		const outcome = await payHost(event, server);
		if (outcome === "granted") {
			result.granted += 1;
		} else if (outcome === "too_few") {
			result.tooFew += 1;
		}
	}
	return result;
}
