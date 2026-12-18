// The newest entries of the Updates hub (GET /api/updates, the source of
// /updates and the patch notes) for the update page: the "Latest update
// notes" list and the "Latest" tiles of "And so much more". A blog post,
// patch note or event published on the site shows here by itself, with no
// change to this page. The read is passed in (lib/legends-feed.ts passes the
// site's public read), so this is tested without module mocks. Any failure
// leaves the feed empty and the page shows its own notes as before.
import { type UpdateCard, updatesPageSchema } from "@hype/contracts/updates";

import { UPDATE_SLUG } from "./legends-data";

/** The hub's public read (apps/server routes/updates.ts). */
export const UPDATES_PATH = "/api/updates";

/**
 * The update's season began on 1 December 2026 (snow, the advent calendar,
 * Secret Santa); every entry from then on belongs on its page.
 */
export const FEED_SINCE = Date.UTC(2026, 11, 1);

/** At most this many entries, newest first. */
export const FEED_MAX = 6;

/** The hub's row of this page itself, which would only link back here. */
const SELF = `/${UPDATE_SLUG}`;

/** The hub's newest entries since FEED_SINCE, newest first; [] on failure. */
export async function legendsFeedFrom(
	get: (path: string) => Promise<unknown>
): Promise<UpdateCard[]> {
	try {
		const answer = updatesPageSchema.safeParse(await get(UPDATES_PATH));
		if (!answer.success) {
			return [];
		}
		return answer.data.items
			.filter((item) => {
				const at = Date.parse(item.date);
				return Number.isFinite(at) && at >= FEED_SINCE && item.href !== SELF;
			})
			.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
			.slice(0, FEED_MAX);
	} catch {
		return [];
	}
}
