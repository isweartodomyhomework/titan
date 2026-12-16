// What the Home page picks (issue #570), pure and unit tested: the servers it
// lists, the one "Join best server" dials, the picture it opens on and the
// release notes it shows.
import { isFavoriteIn } from "./servers";
import type { FavoriteServer, Server } from "./types";

const players = (server: Server) => server.state?.players ?? 0;

/** Live, not password locked and with a free seat. */
export const isJoinable = (server: Server) =>
	server.live &&
	server.state !== null &&
	!server.state.locked &&
	server.state.players < server.state.slots;

/** Live servers for the Home list: favourites first, then the busiest. */
export function topServers(
	servers: readonly Server[],
	favorites: readonly FavoriteServer[],
	count = 5
): Server[] {
	return servers
		.filter((server) => server.live && server.state)
		.sort(
			(a, b) =>
				Number(isFavoriteIn(favorites, b)) -
					Number(isFavoriteIn(favorites, a)) || players(b) - players(a)
		)
		.slice(0, count);
}

/**
 * Where "Join best server" goes: the joinable server with the most players,
 * a favourite winning a tie. Null when no server has a free seat.
 */
export function bestServer(
	servers: readonly Server[],
	favorites: readonly FavoriteServer[]
): Server | null {
	let best: Server | null = null;
	for (const server of servers) {
		if (!isJoinable(server)) {
			continue;
		}
		if (
			!best ||
			players(server) > players(best) ||
			(players(server) === players(best) &&
				isFavoriteIn(favorites, server) &&
				!isFavoriteIn(favorites, best))
		) {
			best = server;
		}
	}
	return best;
}

/** The header picture: the hand-picked wide group shot, else the first. */
export const HERO_SCENE = "veterans";

export function heroScene<T extends { file: string }>(
	scenes: readonly T[]
): T | null {
	return scenes.find((s) => s.file === HERO_SCENE) ?? scenes[0] ?? null;
}

export interface DiskShare {
	bytes: number;
	key: string;
	name: string;
	/** Share of all installed bytes, 0 to 1. */
	part: number;
}

/** Installed packs by size on disk, biggest first, for the stacked bar. */
export function diskShares(
	packs: readonly {
		key: string;
		local: { size: number } | null;
		name: string;
	}[]
): DiskShare[] {
	const installed = packs.filter((p) => p.local && p.local.size > 0);
	const total = installed.reduce((sum, p) => sum + (p.local?.size ?? 0), 0);
	return installed
		.map((p) => ({
			bytes: p.local?.size ?? 0,
			key: p.key,
			name: p.name,
			part: total > 0 ? (p.local?.size ?? 0) / total : 0,
		}))
		.sort((a, b) => b.bytes - a.bytes);
}

/** "4 / 24" as a share for the players bar, 0 to 1. */
export const fillOf = (players: number, slots: number) =>
	slots > 0 ? Math.min(1, Math.max(0, players / slots)) : 0;

export interface ReleaseNotes {
	items: string[];
	title: string;
	version: string;
}

const VERSION_FILE = /(\d+)\.(\d+)\.(\d+)\.md$/u;
const HEADING = /^#{1,3}\s+/u;
const BULLET = /^[-*]\s+/u;

type Version = [number, number, number];

const versionOf = (path: string): Version | null => {
	const match = VERSION_FILE.exec(path);
	return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
};

const compare = (a: Version, b: Version) =>
	a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** One release-notes file: its heading and its bullet points. */
export function parseNotes(version: string, markdown: string): ReleaseNotes {
	const lines = markdown.split("\n").map((line) => line.trim());
	const heading = lines.find((line) => HEADING.test(line));
	return {
		items: lines
			.filter((line) => BULLET.test(line))
			.map((line) => line.replace(BULLET, "").replaceAll("**", "")),
		title: heading ? heading.replace(HEADING, "") : `Titan Desktop ${version}`,
		version,
	};
}

/**
 * The notes of the version running (`current`), else of the newest release
 * before it, else of the newest there is. `files` maps a path ending in
 * `x.y.z.md` to its markdown.
 */
export function latestNotes(
	files: Record<string, string>,
	current?: string
): ReleaseNotes | null {
	const releases = Object.entries(files)
		.map(([path, markdown]) => ({ markdown, version: versionOf(path) }))
		.filter(
			(r): r is { markdown: string; version: Version } => r.version !== null
		)
		.sort((a, b) => compare(b.version, a.version));
	const running = current ? versionOf(`${current}.md`) : null;
	const pick =
		(running && releases.find((r) => compare(r.version, running) <= 0)) ||
		releases[0];
	return pick ? parseNotes(pick.version.join("."), pick.markdown) : null;
}
