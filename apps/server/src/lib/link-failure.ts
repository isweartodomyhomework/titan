/**
 * Discord and GitHub link failures (#786). Better Auth answers a failed OAuth
 * callback with a redirect to the page that started the link, carrying
 * `?error=<code>`. Nothing recorded that code, so a player's "Linking didn't
 * finish" could not be traced in the logs. This reads it off the redirect and
 * logs one `auth.link_failed` event per failure: provider, code and account.
 */
import { LINKED_PROVIDERS, type LinkedProvider } from "@hype/auth";
import { log } from "evlog";

const CALLBACK_PREFIX = "/api/auth/callback/";
/** Any origin: only the query of the redirect target is read. */
const PARSE_BASE = "https://titan.invalid";

export interface LinkFailure {
	code: string;
	description?: string;
	provider: LinkedProvider;
}

/** The failure a Better Auth callback response reports, or null if none. */
export function linkFailureOf(
	path: string,
	response: Pick<Response, "headers" | "status">
): LinkFailure | null {
	if (!path.startsWith(CALLBACK_PREFIX)) {
		return null;
	}
	const id = path.slice(CALLBACK_PREFIX.length);
	const provider = LINKED_PROVIDERS.find((p) => p === id);
	if (!provider || response.status < 300 || response.status >= 400) {
		return null;
	}
	const location = response.headers.get("location");
	if (!location) {
		return null;
	}
	let target: URL;
	try {
		target = new URL(location, PARSE_BASE);
	} catch {
		return null;
	}
	const code = target.searchParams.get("error");
	if (!code) {
		return null;
	}
	const description = target.searchParams.get("error_description");
	return {
		code: code.slice(0, 64),
		provider,
		...(description ? { description: description.slice(0, 200) } : {}),
	};
}

/** Logs one event when `response` is a failed link, with the account if known. */
export function reportLinkFailure(
	path: string,
	response: Pick<Response, "headers" | "status">,
	userId: string | undefined
) {
	const failure = linkFailureOf(path, response);
	if (failure) {
		log.warn({
			action: "auth.link_failed",
			...failure,
			userId: userId ?? null,
		});
	}
}
