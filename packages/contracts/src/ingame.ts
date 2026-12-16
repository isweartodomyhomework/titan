// The game's own browser: the big MOTD panel the game plugins open over
// Team Fortress 2 (`Titan_ShowMOTD` in game/tf/addons/sourcemod/scripting/
// include/titan/common/motd.inc). It is a fixed window of 640:430 with no
// address bar, no Back button and no tabs, and its pixel size follows the
// screen: 960x645 on a 720p screen, 1440x968 on 1080p, 2880x1935 on 4K
// (resource/ui/textwindowcustomserver.res). The web app marks such a page
// view with `data-ingame` on <html> (apps/web src/app/layout.tsx), sizes
// its text by the panel height (apps/web src/ingame.css) and opens every
// link in the panel itself (apps/web components/ingame/ingame-links.tsx).
// zod-free, for the web proxy and the API's MOTD sign-in route.

/** Set by the MOTD sign-in and by `?ingame=1`: this browser is the panel. */
export const INGAME_COOKIE = "titan_ingame";

/** How long the cookie holds: the length of the MOTD session (2 h). */
export const INGAME_COOKIE_SECONDS = 2 * 3600;

/** `?ingame=1` on any page marks the browser as the panel (sets the cookie). */
export const INGAME_PARAM = "ingame";

/** Request header the web proxy sets for the layout; never trusted from a client. */
export const INGAME_HEADER = "x-ingame";

/**
 * The User-Agent of an HTML panel inside a Source game. Not the Steam client
 * and not the Steam overlay ("Valve Client/…", "Valve Steam GameOverlay/…"):
 * those are ordinary browsers with tabs and windows of any size, where the
 * panel's text size and single-window links would be wrong. The join window
 * says what it is with `?ingame=1`, so it never depends on this.
 */
const INGAME_UA_RE = /valve source client/i;

/** True when `?ingame=` asks for the panel look. */
export const asksIngame = (param: string | null | undefined): boolean =>
	param === "1";

/**
 * Whether a page view comes from the game's panel: it says so (`?ingame=1`),
 * it carries the cookie, or its User-Agent names a Source game's panel.
 */
export function isIngame(view: {
	cookie?: string | null;
	param?: string | null;
	userAgent?: string | null;
}): boolean {
	return (
		asksIngame(view.param) ||
		view.cookie === "1" ||
		INGAME_UA_RE.test((view.userAgent ?? "").slice(0, 512))
	);
}
