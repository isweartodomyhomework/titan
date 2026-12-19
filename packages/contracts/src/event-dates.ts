// Event dates (#872): every running event, pass and season that has an end
// date, on one admin page (/admin/event-dates), so moving an end needs no
// code change. Mounted under /api/admin by routes/admin/event-dates.ts.
//
//   GET   /event-dates        admin  what is running now and when it ends
//   PATCH /event-dates/:key   admin  move one end date { endsAt, reason }
import { z } from "zod";

/**
 * - `legendsHunt`: Defeat the 7 Legends (legends still standing escape and
 *   the hunt settles at its end).
 * - `season`: the progression season (its board freezes and pays at its end).
 * - `event`: one occurrence of a calendar event (its boosts stop at its end).
 * - `challengeSet`: a challenge pack (its challenges close at its end).
 * - `advent`: an advent calendar (its keepsake wall comes down at its end).
 */
export const EVENT_DATE_KINDS = [
	"legendsHunt",
	"season",
	"event",
	"challengeSet",
	"advent",
] as const;
export type EventDateKind = (typeof EVENT_DATE_KINDS)[number];

/** Furthest an end may move: a year and a month from now (a typo guard). */
export const EVENT_DATE_MAX_AHEAD_DAYS = 400;

const objectIdText = "[a-f0-9]{24}";
const EVENT_DATE_KEY = new RegExp(
	`^(legends-hunt|season|advent:\\d{4}|event:${objectIdText}|challenge-set:${objectIdText})$`,
	"u"
);

export const eventDateSchema = z.object({
	endsAt: z.string(),
	/** Where the rest of it is managed, or null. */
	href: z.string().nullable(),
	/** Stable id of the row: `legends-hunt`, `season`, `event:<id>`, ... */
	key: z.string(),
	kind: z.enum(EVENT_DATE_KINDS),
	label: z.string(),
	/** Why the end cannot move now (settled, already over), or null. */
	locked: z.string().nullable(),
	/** What happens at the end, in plain words. */
	note: z.string(),
	startsAt: z.string().nullable(),
});
export type EventDate = z.infer<typeof eventDateSchema>;

/** `GET /api/admin/event-dates`: soonest end first. */
export const eventDatesSchema = z.object({
	items: z.array(eventDateSchema),
});
export type EventDates = z.infer<typeof eventDatesSchema>;

export const eventDateKeyParamSchema = z.object({
	key: z.string().regex(EVENT_DATE_KEY, "Unknown event key"),
});

/** `PATCH /api/admin/event-dates/:key`: the new end and why (staff log). */
export const eventDatePatchSchema = z.object({
	endsAt: z.iso.datetime({ offset: true }),
	reason: z.string().trim().min(3).max(200),
});
export type EventDatePatch = z.infer<typeof eventDatePatchSchema>;

/** The answer to a PATCH: the old and the new end. */
export const eventDateChangeSchema = z.object({
	from: z.string(),
	key: z.string(),
	to: z.string(),
});
export type EventDateChange = z.infer<typeof eventDateChangeSchema>;
