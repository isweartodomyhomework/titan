/**
 * Double-submit guard for API clients: while a mutation is in flight, the
 * same mutation again (same method, path, body and explicit key) joins it
 * instead of sending a second request. A double click, a doubled Enter or two
 * components firing the same write apply once, even where a button was not
 * disabled while pending. The server-side `idempotent()` routes cover
 * retries of one attempt; this covers two attempts the user made by accident.
 *
 * A finished mutation leaves the map: the same write after it settles is a
 * new action and goes out (buy one, then buy another).
 */
import { isMutation } from "./idempotency";

/**
 * The flight key of a request, or null when it must always go out on its own
 * (reads, form uploads, streams and other bodies that cannot be compared).
 */
export function mutationFlightKey(
	method: string,
	path: string,
	body: unknown,
	idempotencyKey?: string | false
): string | null {
	if (!isMutation(method)) {
		return null;
	}
	if (
		body !== undefined &&
		body !== null &&
		typeof body === "object" &&
		!Array.isArray(body) &&
		Object.getPrototypeOf(body) !== Object.prototype
	) {
		// FormData, Blob, streams, class instances: not comparable as JSON.
		return null;
	}
	let json: string;
	try {
		json = JSON.stringify(body ?? null);
	} catch {
		return null;
	}
	const key = typeof idempotencyKey === "string" ? idempotencyKey : "";
	return `${method.toUpperCase()} ${path} ${key} ${json}`;
}

export interface SingleFlight {
	/** Requests in flight now (tests, diagnostics). */
	readonly size: () => number;
	<T>(key: string | null, start: () => Promise<T>): Promise<T>;
}

/** One map of in-flight mutations (one per API client). */
export function createSingleFlight(): SingleFlight {
	const inFlight = new Map<string, Promise<unknown>>();
	const run = <T>(key: string | null, start: () => Promise<T>): Promise<T> => {
		if (key === null) {
			return start();
		}
		const pending = inFlight.get(key);
		if (pending) {
			return pending as Promise<T>;
		}
		const promise = Promise.resolve()
			.then(start)
			.finally(() => {
				if (inFlight.get(key) === promise) {
					inFlight.delete(key);
				}
			});
		inFlight.set(key, promise);
		return promise;
	};
	return Object.assign(run, { size: () => inFlight.size }) as SingleFlight;
}
