// The address rules of link previews (#237). The fetch itself is the news
// fetcher's guarded GET (../news/fetch.ts): every DNS answer must be public,
// the socket is pinned to the vetted address, redirects (at most 3) are
// checked again, one deadline, a byte cap. This file only decides which
// URLs may be asked for at all, on the first address and on every redirect.
import { isIP } from "node:net";

import { FeedFetchError } from "../news/errors";
import { bareHost, isPublicAddress, parseHttpAddress } from "../news/net-guard";

/** Default ports of http and https (an empty `URL.port`), plus 80 and 443. */
export const LINK_PORTS: readonly string[] = ["", "80", "443"];

/**
 * Throws unless a link preview may request `url`: http or https on port 80
 * or 443, no user name or password, and a literal IP must be public. Host
 * names are resolved and checked by the fetcher.
 */
export function assertLinkFetchable(url: URL): void {
	if (url.protocol !== "https:" && url.protocol !== "http:") {
		throw new FeedFetchError("BAD_ADDRESS", "Only http and https are read.");
	}
	if (url.username || url.password) {
		throw new FeedFetchError(
			"BAD_ADDRESS",
			"An address with a user name or password is refused."
		);
	}
	if (!LINK_PORTS.includes(url.port)) {
		throw new FeedFetchError("BAD_ADDRESS", "Only ports 80 and 443 are read.");
	}
	const host = bareHost(url);
	if (!host) {
		throw new FeedFetchError("BAD_ADDRESS", "The address has no host name.");
	}
	if (isIP(host) && !isPublicAddress(host)) {
		throw new FeedFetchError(
			"PRIVATE_ADDRESS",
			"The address points inside a private network."
		);
	}
	// A dotless name ("localhost", "metadata") only means something inside a
	// network; public pages live under a public suffix.
	if (!(isIP(host) || host.includes("."))) {
		throw new FeedFetchError(
			"PRIVATE_ADDRESS",
			"The address points inside a private network."
		);
	}
}

/** Parses a posted address and applies the rules above. */
export function parseLinkUrl(raw: string): URL {
	const url = parseHttpAddress(raw);
	assertLinkFetchable(url);
	return url;
}
