// Which addresses a bot token may be sent to. Shared by the command bot
// (config.ts) and the presence service (dm-relay.ts).

/**
 * http is only allowed to the machine itself. A bare name such as `api` can
 * resolve to another host through a resolver search domain, and the bearer
 * token would travel there in cleartext.
 */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** https anywhere, http only to localhost or 127.0.0.1; never credentials, a path or a query in the URL. */
export function isSafeOrigin(raw: string): boolean {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return false;
	}
	if (url.username || url.password || url.search || url.hash) {
		return false;
	}
	if (url.pathname !== "/" && url.pathname !== "") {
		return false;
	}
	return (
		url.protocol === "https:" ||
		(url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname))
	);
}
