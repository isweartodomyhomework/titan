// Post insights (#790): which post a follow came from. Kept apart from
// post-view-tracker so the follow button (on every profile and hover card)
// does not load the tracker and its request schemas.

/** A follow counts from the post whose author link was used this recently. */
const FOLLOW_WINDOW_MS = 10 * 60_000;

let lastAuthorLink: { at: number; postId: string; steamId: string } | null =
	null;

/** Remembers that a post card's author link was clicked or hovered. */
export function noteAuthorLink(hit: { postId: string; steamId: string }) {
	lastAuthorLink = { at: Date.now(), ...hit };
}

/** `viaPostId` for a follow of `steamId`, when it came from a post. */
export function followVia(steamId: string): { viaPostId?: string } {
	const last = lastAuthorLink;
	if (last?.steamId === steamId && Date.now() - last.at < FOLLOW_WINDOW_MS) {
		return { viaPostId: last.postId };
	}
	return {};
}
