// Double-submit and ordering guards for the launcher's own writes to the
// titan.tf account (#804). The website's components that the launcher draws
// (the Feed) already go through packages/site's api-client, which joins a
// repeated mutation while it is in flight; these cover the launcher's native
// commands (chat, sidebar layout).
import { createSingleFlight } from "@hype/contracts/single-flight";

/**
 * Launcher writes in flight. The same write again (same flight key) joins
 * the running one instead of going out a second time: a double click, a
 * Retry pressed while the first send is still out, two parts of the window
 * firing the same delete. A finished write leaves the map, so the same write
 * after it settles is a new action.
 */
export const launcherWrites = createSingleFlight();

/**
 * A sender for writes where only the newest value matters, such as a PUT of
 * a whole layout. At most one request is in flight; values given meanwhile
 * collapse into the newest, which goes out when the running one ends. Two
 * saves therefore never reach the server out of order, and an older value
 * can't overwrite a newer one. The promise settles once the value given (or
 * a newer one) was sent. `send` handles its own errors; one that still
 * throws doesn't stop the newer values behind it.
 */
export function latestOnly<T>(
	send: (value: T) => Promise<void>
): (value: T) => Promise<void> {
	let running: Promise<void> | null = null;
	let next: { value: T } | null = null;
	const drain = async () => {
		while (next) {
			const { value } = next;
			next = null;
			try {
				// biome-ignore lint/performance/noAwaitInLoops: one save at a time is the point
				await send(value);
			} catch {
				// Reported by `send`; the newer value behind it still goes out.
			}
		}
		running = null;
	};
	return (value) => {
		next = { value };
		running ??= drain();
		return running;
	};
}
