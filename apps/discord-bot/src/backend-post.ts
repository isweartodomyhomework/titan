// One POST to the backend's bot API (/api/discord/bot/*), for the parts of the
// presence service that work for the community server.
import type { RelayConfig } from "./dm-relay";

const TIMEOUT_MS = 10_000;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Resolves with the answer. Throws a message that holds no value or token. */
export type BackendPost = (path: string, body: unknown) => Promise<unknown>;

export function backendPost(
	{ baseUrl, token }: RelayConfig,
	fetchImpl: FetchLike = fetch
): BackendPost {
	return async (path, body) => {
		const res = await fetchImpl(`${baseUrl}/api/discord/bot${path}`, {
			body: JSON.stringify(body),
			headers: {
				Authorization: `Bearer ${token}`,
				"Content-Type": "application/json",
			},
			method: "POST",
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) {
			await res.body?.cancel();
			throw new Error(`backend answered ${res.status}`);
		}
		return res.json();
	};
}
