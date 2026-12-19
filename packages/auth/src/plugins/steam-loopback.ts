/**
 * The loopback callback of the portable Titan Launcher (#961). A portable
 * copy registers no `titan-desktop://` link, so it listens on a random local
 * port and Steam sign-in ends at `http://127.0.0.1:<port>/auth` (RFC 8252
 * §7.3). The port is random, so no trusted-origins list can hold it: this
 * exact shape is accepted instead, and only with an S256 code challenge
 * (steam.ts), under the same confirm page as a custom scheme, since any local
 * app can listen on a port. `localhost` is refused: it may not resolve to the
 * loopback interface (RFC 8252 §8.3).
 */

/**
 * `http://127.0.0.1:<port>/auth`, with at most a plain query (the launcher's
 * `state`). Matched on the raw text, so no other spelling of the address
 * (`127.1`, `2130706433`, `[::1]`), no userinfo, no other path and no
 * fragment passes.
 */
const LOOPBACK_CALLBACK_RE =
	/^http:\/\/127\.0\.0\.1:([1-9]\d{3,4})\/auth(?:\?[\w.~%&=+-]*)?$/;

const MIN_PORT = 1024;
const MAX_PORT = 65_535;

/** True for the portable launcher's loopback callback (port 1024-65535). */
export function isLoopbackCallback(url: string): boolean {
	const port = Number(LOOPBACK_CALLBACK_RE.exec(url)?.[1]);
	return port >= MIN_PORT && port <= MAX_PORT;
}
