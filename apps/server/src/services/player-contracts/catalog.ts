// Maps and gamemodes the server list knows, for task filters:
// - maps: every map an enabled server reported in its heartbeats (kept 7
//   days) plus the Maps Center list (new_maps);
// - gamemodes: the modes titan-modes knows (@hype/contracts/game-modes) that
//   an enabled server's current hostname shows
//   (the server list has no gamemode field; it matches hostnames the same way
//   for the daily raid).
// Cached for a minute: the designer reads them on every page view.
import { GAME_MODES } from "@hype/contracts/game-modes";
import { GameServerModel, HeartbeatPingModel, NewMapModel } from "@hype/db";

/** `sm_servertype` values the game servers know (titan-modes). */
export const SERVER_GAMEMODES = GAME_MODES.map((m) => m.name).sort((a, b) =>
	a.localeCompare(b)
);

const TTL_MS = 60_000;
const MAP_NAME = /^[a-z0-9_]{3,64}$/i;

interface Cached {
	at: number;
	gamemodes: string[];
	maps: string[];
}
let cache: Cached | null = null;

/** Forget the cached catalog (tests, after seeding servers). */
export function clearCatalogCache(): void {
	cache = null;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function load(now: number): Promise<Cached> {
	const servers = await GameServerModel.find(
		{ enabled: true },
		{ _id: 1, lastPingId: 1 }
	).lean();
	const since = new Date(now - 7 * 86_400_000);
	const [pingMaps, newMaps, latest] = await Promise.all([
		HeartbeatPingModel.distinct("map", {
			serverId: { $in: servers.map((s) => s._id) },
			time: { $gt: since },
		}),
		NewMapModel.distinct("map"),
		HeartbeatPingModel.find(
			{
				_id: {
					$in: servers.flatMap((s) => (s.lastPingId ? [s.lastPingId] : [])),
				},
			},
			{ hostname: 1 }
		).lean(),
	]);
	const maps = [...new Set([...pingMaps, ...newMaps].map(String))]
		.filter((m) => MAP_NAME.test(m))
		.sort((a, b) => a.localeCompare(b));
	const hostnames = latest.map((p) => p.hostname ?? "");
	const gamemodes = SERVER_GAMEMODES.filter((g) =>
		hostnames.some((h) => new RegExp(`\\b${escapeRegExp(g)}\\b`, "i").test(h))
	);
	return { at: now, gamemodes, maps };
}

async function catalog(): Promise<Cached> {
	const now = Date.now();
	if (!cache || now - cache.at > TTL_MS) {
		cache = await load(now);
	}
	return cache;
}

export const knownMaps = async (): Promise<string[]> => (await catalog()).maps;
export const knownGamemodes = async (): Promise<string[]> =>
	(await catalog()).gamemodes;
