// "Played together" for the player ranking (#1056): the players who were on
// the same game server as the viewer at the same time lately, from the game
// sessions (`game_presences`, kept 90 days). Two indexed reads: the viewer's
// last sessions, then the other sessions on those servers that overlap them.
import { type GamePresence, GamePresenceModel, ProfileModel } from "@hype/db";
import type { QueryFilter } from "mongoose";

import type { Interaction } from "./contacts";

/** The viewer's newest sessions looked at. */
const SESSIONS_READ = 12;
/** Other players' sessions read for those (busy servers stop here). */
const OTHERS_READ = 600;
/** Shorter time together than this is a pass in the hall, not a game. */
export const MIN_TOGETHER_MS = 3 * 60_000;
export const PLAYED_TOGETHER_WEIGHT = 8;
/** One long game counts at most this many times a short one. */
const MAX_LENGTH_FACTOR = 2;
const HOUR_MS = 3_600_000;

interface Oid {
	toString: () => string;
}

export interface SessionSpan {
	endedAt?: Date | null;
	/** Last heartbeat: the end of a session still open. */
	lastSeenAt?: Date | null;
	serverId: Oid;
	startedAt: Date;
}

export interface OtherSession extends SessionSpan {
	userId?: Oid | null;
}

const endOf = (s: SessionSpan): Date =>
	s.endedAt ?? s.lastSeenAt ?? s.startedAt;

/** The time two sessions shared on one server: when it ended and how long. */
export function overlapOf(
	a: SessionSpan,
	b: SessionSpan
): { end: Date; ms: number } | null {
	if (String(a.serverId) !== String(b.serverId)) {
		return null;
	}
	const start = Math.max(a.startedAt.getTime(), b.startedAt.getTime());
	const end = Math.min(endOf(a).getTime(), endOf(b).getTime());
	return end > start ? { end: new Date(end), ms: end - start } : null;
}

/**
 * One interaction per shared game of at least MIN_TOGETHER_MS: weighted a
 * little more for a long game (up to twice), dated at its end.
 */
export function togetherInteractions(
	mine: SessionSpan[],
	others: OtherSession[],
	selfId: string
): Interaction[] {
	const out: Interaction[] = [];
	for (const other of others) {
		const userId = other.userId ? String(other.userId) : "";
		if (!userId || userId === selfId) {
			continue;
		}
		for (const session of mine) {
			const shared = overlapOf(session, other);
			if (!shared || shared.ms < MIN_TOGETHER_MS) {
				continue;
			}
			const factor = Math.min(MAX_LENGTH_FACTOR, 1 + shared.ms / (2 * HOUR_MS));
			out.push({
				at: shared.end,
				dated: true,
				reason: "Played together",
				userId,
				weight: PLAYED_TOGETHER_WEIGHT * factor,
			});
		}
	}
	return out;
}

/** The players the viewer played with lately, as interactions. */
export async function playedTogetherInteractions(
	userId: string,
	since: Date
): Promise<Interaction[]> {
	const me = await ProfileModel.findOne({ userId }, "steamId").lean<{
		steamId?: string;
	}>();
	if (!me?.steamId) {
		return [];
	}
	// The { steamId, endedAt, startedAt } index; a player has few sessions.
	const mine = await GamePresenceModel.find(
		{ startedAt: { $gte: since }, steamId: me.steamId },
		"serverId startedAt endedAt lastSeenAt"
	)
		.sort({ startedAt: -1 })
		.limit(SESSIONS_READ)
		.lean<SessionSpan[]>();
	if (mine.length === 0) {
		return [];
	}
	// The { serverId, endedAt } index: sessions on the same server that ended
	// after this one started (or are still open) and began before it ended.
	const branches = mine.flatMap((s) => [
		{
			endedAt: { $gte: s.startedAt },
			serverId: s.serverId,
			startedAt: { $lte: endOf(s) },
		},
		{ endedAt: null, serverId: s.serverId, startedAt: { $lte: endOf(s) } },
	]);
	// The branches carry the sessions' lean ids, which Mongoose's typed filter
	// keys do not take; the filter meets those types here, once.
	const filter: Record<string, unknown> = {
		$or: branches,
		steamId: { $ne: me.steamId },
	};
	const others = await GamePresenceModel.find(
		filter as QueryFilter<GamePresence>,
		"serverId userId startedAt endedAt lastSeenAt"
	)
		.limit(OTHERS_READ)
		.lean<OtherSession[]>();
	return togetherInteractions(mine, others, userId);
}
