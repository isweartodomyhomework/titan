// Admin console: event dates (#872). Every running event, pass and season
// with an end date, editable in one place (services/admin/event-dates.ts).
//
//   GET   /event-dates                        admin  what is running and when it ends
//   PATCH /event-dates/:key { endsAt, reason } admin  move one end (staff log, Idempotency-Key)
import {
	eventDateChangeSchema,
	eventDateKeyParamSchema,
	eventDatePatchSchema,
	eventDatesSchema,
} from "@hype/contracts/event-dates";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { listEventDates, setEventDate } from "../../services/admin/event-dates";
import { actorOf } from "./shared";

export const eventDatesAdminRoutes = new Hono<AppEnv>()
	/** GET /api/admin/event-dates: everything running that has an end. */
	.get(
		"/event-dates",
		describe({
			response: eventDatesSchema,
			summary: "Running events, passes and seasons with their end dates",
		}),
		requireRole("admin"),
		async (c) => c.json({ items: await listEventDates() })
	)
	/** PATCH /api/admin/event-dates/:key: move one end date. */
	.patch(
		"/event-dates/:key",
		describe({
			response: eventDateChangeSchema,
			summary: "Move the end date of a running event, pass or season",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", eventDateKeyParamSchema),
		validate("json", eventDatePatchSchema),
		async (c) => {
			const { key } = c.req.valid("param");
			const body = c.req.valid("json");
			return c.json(await setEventDate(actorOf(c), key, body));
		}
	);
