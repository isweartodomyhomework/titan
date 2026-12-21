import { type LiveState, liveCovers } from "@/lib/live/status-store";

/** localStorage key holding the time of this browser's last presence beat. */
export const LAST_BEAT_KEY = "hype.presence.lastBeat";
/** Skip a beat when another tab or page load sent one this recently. */
export const MIN_BEAT_GAP_MS = 60_000;

interface BeatStore {
	getItem: (key: string) => string | null;
	setItem: (key: string, value: string) => void;
}

/**
 * Cross-tab de-duplication for the web presence heartbeat: true (and the
 * timestamp is claimed) when no beat was sent from this browser within
 * `MIN_BEAT_GAP_MS`. Without storage every beat is sent. `key` and `gapMs`
 * keep another beat (the active-time beat, #1206) apart from presence.
 */
export function claimPresenceBeat(
	store: BeatStore | null,
	now = Date.now(),
	key = LAST_BEAT_KEY,
	gapMs = MIN_BEAT_GAP_MS
): boolean {
	if (!store) {
		return true;
	}
	try {
		const last = Number(store.getItem(key));
		if (Number.isFinite(last) && last > 0 && now - last < gapMs) {
			return false;
		}
		store.setItem(key, String(now));
	} catch {
		// storage unavailable or full: beat anyway
	}
	return true;
}

/** How long the heartbeat waits for the live stream to open before it beats. */
export const STREAM_OPEN_GRACE_MS = 10_000;

/**
 * When the web heartbeat sends its first beat, in ms from now, or null for
 * "no heartbeat". A signed-in browser whose live stream is open marks the
 * user present on the server by itself (`GET /api/live`), so the heartbeat
 * only runs while the stream does not cover the user: while it is still
 * opening (after a grace period), in fallback, or open without the `own`
 * scope.
 */
export function presenceBeatDelay(
	signedIn: boolean,
	live: LiveState
): number | null {
	if (!signedIn || liveCovers(live, "own")) {
		return null;
	}
	return live.status === "connecting" ? STREAM_OPEN_GRACE_MS : 0;
}
