// A tab opened before a deploy asks for code files of the old build, which
// the new build no longer serves: Next.js throws a ChunkLoadError on the next
// click. That is not a bug in our code, and only a reload fixes it, so the
// error boundaries reload the page once (with the same URL) instead of
// showing the error screen, and do not report it as a client error.

const STALE_BUILD = [
	/ChunkLoadError/,
	/Failed to load chunk/i,
	/Loading (CSS )?chunk [\w-]+ failed/i,
	/Failed to fetch dynamically imported module/i,
	/error loading dynamically imported module/i,
	/Importing a module script failed/i,
];

/** The error means this tab runs an old build (a code file is gone). */
export function isStaleBuildError(error: unknown): boolean {
	if (!(error instanceof Error)) {
		return false;
	}
	const text = `${error.name} ${error.message}`;
	return STALE_BUILD.some((pattern) => pattern.test(text));
}

/** When the last reload for a stale build happened (ms), per tab. */
export const STALE_RELOAD_KEY = "titan:stale-build-reload";

/** No second reload within this time: a build that is really broken stops. */
export const STALE_RELOAD_GAP_MS = 60_000;

interface Reloader {
	now?: number;
	reload?: () => void;
	storage?: Pick<Storage, "getItem" | "setItem">;
}

/**
 * Reload the page for `error` when it means an old build, once a minute at
 * most. True when it reloads (the caller shows nothing more).
 */
export function reloadForNewBuild(
	error: unknown,
	{
		now = Date.now(),
		reload = () => window.location.reload(),
		storage,
	}: Reloader = {}
): boolean {
	if (!isStaleBuildError(error)) {
		return false;
	}
	try {
		const store = storage ?? window.sessionStorage;
		const last = Number(store.getItem(STALE_RELOAD_KEY) ?? 0);
		if (now - last < STALE_RELOAD_GAP_MS) {
			return false;
		}
		store.setItem(STALE_RELOAD_KEY, String(now));
	} catch {
		// No storage (private mode): no guard against a loop, so no reload.
		return false;
	}
	reload();
	return true;
}
