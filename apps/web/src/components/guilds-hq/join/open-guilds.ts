// The guilds a player without one can join now, for /guilds/discover.
import type { BoardRow } from "../types";

/** How many the page shows: the board has the rest. */
export const OPEN_GUILDS_SHOWN = 6;

/**
 * Guilds with a free seat that a player can join by themselves: the ones
 * anyone may join first, then the ones that take requests, each in board
 * order. Invite-only and full guilds are left out.
 */
export function openGuilds(rows: readonly BoardRow[]): BoardRow[] {
	const free = rows.filter((row) => row.memberCount < row.seats);
	return [
		...free.filter((row) => row.joinMode === "open"),
		...free.filter((row) => row.joinMode === "request"),
	].slice(0, OPEN_GUILDS_SHOWN);
}
