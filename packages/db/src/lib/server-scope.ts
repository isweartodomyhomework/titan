// Where a staff grant or a ban applies: the `servers` field of `RoleGrant` and
// `Ban` (docs/game/STAFF-SYNC.md, same rules as renown.tf's staff sync).
//
// - unset, empty or containing "*": every game server (and, for a ban, the
//   website too: only such a ban signs the player out and blocks trading);
// - otherwise a list of entries, each a GameServer id (24 hex) or a mode,
//   `tag:<tag>`, matching every server whose registry `tags` hold that tag
//   (also servers added to the mode later).

/** The scope entry meaning every server. */
export const ALL_SERVERS = "*";

/** Prefix of a mode entry (`tag:mvm`). */
export const SCOPE_TAG_PREFIX = "tag:";

/** One scope entry: "*", a GameServer id or `tag:<tag>`. */
export const SCOPE_ENTRY_RE = /^(?:\*|[a-f0-9]{24}|tag:[a-z0-9_-]{1,32})$/;

/** Normalised scope: ["*"] for every server, else the sorted unique entries. */
export function normalizeServers(
	servers: readonly string[] | null | undefined
): string[] {
	if (!servers || servers.length === 0 || servers.includes(ALL_SERVERS)) {
		return [ALL_SERVERS];
	}
	return [...new Set(servers)].sort();
}

/** True when the scope covers every server. */
export const isAllServers = (
	servers: readonly string[] | null | undefined
): boolean => normalizeServers(servers)[0] === ALL_SERVERS;

/** The registry fields a scope entry is matched against. */
export interface ScopedServer {
	_id: unknown;
	tags?: readonly string[] | null;
}

/** The scope entries that select `server` (its id, its modes and "*"). */
export const scopeKeysOf = (server: ScopedServer): string[] => [
	ALL_SERVERS,
	String(server._id),
	...(server.tags ?? []).map((tag) => `${SCOPE_TAG_PREFIX}${tag}`),
];

/** True when a scope covers `server`. */
export function scopeCovers(
	servers: readonly string[] | null | undefined,
	server: ScopedServer
): boolean {
	const scope = normalizeServers(servers);
	const keys = new Set(scopeKeysOf(server));
	return scope.some((entry) => keys.has(entry));
}

/** Rows that apply everywhere (no scope, an empty one, or "*"). */
export const allServersFilter = () => ({
	$or: [
		{ servers: null }, // missing or null
		{ servers: { $size: 0 } },
		{ servers: ALL_SERVERS },
	],
});

/** Rows that apply on `server` (everywhere, by id or by one of its modes). */
export const onServerFilter = (server: ScopedServer) => ({
	$or: [
		{ servers: null }, // missing or null
		{ servers: { $size: 0 } },
		{ servers: { $in: scopeKeysOf(server) } },
	],
});
