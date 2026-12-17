// What /events shows: the events running now and the next ones, from the
// approved events of the public events page.
import { eventsInRange } from "../events/queries";
import type { EventsView } from "./world-schemas";

const SHOWN = 8;
const AHEAD_MS = 14 * 24 * 3_600_000;

/** Live events first, then the next ones by start, at most 8. */
export async function eventsView(now = new Date()): Promise<EventsView> {
	const found = await eventsInRange(
		null,
		now,
		new Date(now.getTime() + AHEAD_MS),
		"all"
	);
	const nowIso = now.toISOString();
	const events = found
		// Ended ones that still overlap the day are no use in a list of what is on.
		.filter((e) => e.live || e.startAt >= nowIso)
		.sort(
			(a, b) =>
				Number(b.live) - Number(a.live) || a.startAt.localeCompare(b.startAt)
		)
		.slice(0, SHOWN)
		.map((e) => ({
			allDay: e.allDay,
			endAt: e.endAt,
			going: e.counts.yes,
			id: e.id,
			live: e.live,
			startAt: e.startAt,
			title: e.title,
		}));
	return { events };
}
