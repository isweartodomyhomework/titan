// Map starts in a server's chat. The game event `server.map` stores one row
// per map start (`recordMapChange`); the chat returns them with its history
// (messages.ts) and the live feed pushes new ones (live/feed.ts, hub kind
// "map"). The website and the launcher draw each one as a marker between the
// lines. Server channels only: the global channel would list every server's.
import type { ChatMapChange } from "@hype/contracts/chat";
import { ChatMapChangeModel } from "@hype/db";

import { mapMode } from "../game/server-admin/hop-modes";
import { mapKey } from "../maps/keys";
import { loadEntryFacts, type MapEntryFacts } from "../maps/list-sources";
import { CHANNEL_PAGE_LIMIT } from "./format";

export type ChatMapChangeDto = ChatMapChange<Date>;

/** A stored map start (lean `ChatMapChange`). */
export interface MapChangeRow {
	_id: { toString: () => string };
	at: Date;
	channel: string;
	map: string;
}

/**
 * A reload of the same map within this time is not a new marker (a server
 * restart loop or `changelevel` to the map that is already running).
 */
export const SAME_MAP_QUIET_MS = 5 * 60_000;

const DUPLICATE_KEY = 11_000;

/** Store a map start once per game event. */
export async function recordMapChange(input: {
	at: Date;
	channel: string;
	eventId: string;
	map: string;
}): Promise<void> {
	const map = input.map.trim();
	if (!(map && input.channel)) {
		return;
	}
	const last = await ChatMapChangeModel.findOne({ channel: input.channel })
		.sort({ at: -1 })
		.select({ at: 1, map: 1 })
		.lean<{ at: Date; map: string } | null>();
	if (
		last &&
		mapKey(last.map) === mapKey(map) &&
		Math.abs(input.at.getTime() - last.at.getTime()) < SAME_MAP_QUIET_MS
	) {
		return;
	}
	try {
		await ChatMapChangeModel.create({
			at: input.at,
			channel: input.channel,
			eventId: input.eventId,
			map,
		});
	} catch (err) {
		// The same event delivered twice: stored already.
		if ((err as { code?: number }).code !== DUPLICATE_KEY) {
			throw err;
		}
	}
}

/** The time span of a read: `since` includes, `after` and `before` exclude. */
export interface MapChangeSpan {
	after?: Date;
	before?: Date;
	since?: Date;
}

/** Map starts of a server channel in a span, oldest first (newest `limit`). */
export async function mapChangesIn(
	channel: string,
	span: MapChangeSpan,
	limit = CHANNEL_PAGE_LIMIT
): Promise<ChatMapChangeDto[]> {
	const at: Record<string, Date> = {};
	if (span.after) {
		at.$gt = span.after;
	}
	if (span.since) {
		at.$gte = span.since;
	}
	if (span.before) {
		at.$lt = span.before;
	}
	const rows = await ChatMapChangeModel.find(
		Object.keys(at).length > 0 ? { at, channel } : { channel }
	)
		.sort({ at: -1 })
		.limit(limit)
		.lean<MapChangeRow[]>();
	rows.reverse();
	return mapChangeDtos(rows);
}

/** Rows as the clients show them: mode from the prefix, picture if any. */
export async function mapChangeDtos(
	rows: readonly MapChangeRow[]
): Promise<ChatMapChangeDto[]> {
	if (rows.length === 0) {
		return [];
	}
	const facts = await loadEntryFacts([
		...new Set(rows.map((r) => mapKey(r.map))),
	]).catch(() => new Map<string, MapEntryFacts>());
	return rows.map((r) => {
		const cover = facts.get(mapKey(r.map))?.cover ?? null;
		return {
			at: r.at,
			id: String(r._id),
			map: r.map,
			mode: mapMode(r.map),
			thumbnail: cover ? { tint: cover.tint, url: cover.url } : null,
		};
	});
}
