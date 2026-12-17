import { Polar } from "@polar-sh/sdk";
import { type Fetcher, HTTPClient } from "@polar-sh/sdk/lib/http.js";

/**
 * The Polar API version every request is pinned to (#733). Without a
 * `Polar-Version` header Polar answers with its Current version, which moves
 * on its own schedule (to 2027-01 on 11 January 2027). Move this only after
 * reading Polar's API changelog for the new version. Webhook payloads have
 * their own version, set on the webhook endpoint in Polar.
 */
export const POLAR_API_VERSION = "2026-10";

export interface PolarConfig {
	POLAR_ACCESS_TOKEN?: string | undefined;
	POLAR_SERVER?: string | undefined;
}

/** The SDK's HTTP client with `Polar-Version` added to every request. */
export function pinnedPolarHttpClient(fetcher?: Fetcher) {
	const client = new HTTPClient(fetcher ? { fetcher } : {});
	client.addHook("beforeRequest", (request) => {
		const pinned = new Request(request);
		pinned.headers.set("Polar-Version", POLAR_API_VERSION);
		return pinned;
	});
	return client;
}

/** The only place a Polar SDK client is made; a test keeps it that way. */
export function createPolarClient(config: PolarConfig) {
	return new Polar({
		accessToken: config.POLAR_ACCESS_TOKEN ?? "",
		httpClient: pinnedPolarHttpClient(),
		server: config.POLAR_SERVER === "production" ? "production" : "sandbox",
	});
}
