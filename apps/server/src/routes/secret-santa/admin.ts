// Staff side of Secret Santa, mounted at /api/secret-santa/admin. The tools
// sit on the event page itself (a staff panel), not in the admin console.
//
//   GET   /overview            mod    event, numbers, editable times
//   PATCH /schedule            root   change stage times that have not passed { reason, times }
//   PATCH /minimum             root   change the per-item minimum { minItemValueCents, reason }
//   POST  /cancel              root   cancel; every wrapped parcel returns { reason }
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	SANTA_SCHEDULE_KEYS,
	type SantaScheduleKey,
} from "@hype/contracts/secret-santa";
import type { SantaStaffOverview } from "@hype/contracts/secret-santa-staff";
import { Hono } from "hono";

import { type AppEnv, requireRole, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	staffCancel,
	staffEditSchedule,
	staffOverview,
	staffSetMinimum,
} from "../../services/secret-santa/staff";
import { actorOf } from "../admin/shared";
import {
	cancelledSchema,
	minimumBody,
	okSchema,
	overviewSchema,
	scheduleBody,
} from "./schemas";

const TAGS = ["secret-santa"];
const ok = { ok: true } as const;

/** The stage times present in a request body. */
function timesOf(
	body: Partial<Record<SantaScheduleKey, Date | undefined>>
): Partial<Record<SantaScheduleKey, Date>> {
	const out: Partial<Record<SantaScheduleKey, Date>> = {};
	for (const key of SANTA_SCHEDULE_KEYS) {
		const value = body[key];
		if (value) {
			out[key] = value;
		}
	}
	return out;
}

export const santaAdminRoutes = new Hono<AppEnv>()
	.use(requireRole("mod"))
	.get(
		"/overview",
		describe({
			response: overviewSchema,
			summary: "Secret Santa staff overview: numbers and editable times",
			tags: TAGS,
		}),
		async (c) => {
			const body: SantaStaffOverview = await staffOverview(new Date());
			return c.json(body);
		}
	)
	.patch(
		"/schedule",
		describe({
			errors: [
				{ code: "STAGE_STARTED", status: 409 },
				{ code: "STAGE_IN_PAST", status: 400 },
				{ code: "SCHEDULE_ORDER", status: 400 },
			],
			response: okSchema,
			summary: "Change Secret Santa stage times that have not passed (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		idempotent(),
		validate("json", scheduleBody),
		async (c) => {
			const { reason, ...times } = c.req.valid("json");
			await staffEditSchedule(actorOf(c), timesOf(times), reason, new Date());
			return c.json(ok);
		}
	)
	.patch(
		"/minimum",
		describe({
			errors: [{ code: "GIFT_CLOSED", status: 409 }],
			response: okSchema,
			summary: "Change the per-item minimum of the event (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		idempotent(),
		validate("json", minimumBody),
		async (c) => {
			const { minItemValueCents, reason } = c.req.valid("json");
			await staffSetMinimum(actorOf(c), minItemValueCents, reason, new Date());
			return c.json(ok);
		}
	)
	.post(
		"/cancel",
		describe({
			errors: [
				{ code: "EVENT_CANCELLED", status: 409 },
				{ code: "TOO_LATE", status: 409 },
			],
			response: cancelledSchema,
			summary: "Cancel the event; every wrapped parcel returns (root)",
			tags: TAGS,
		}),
		requireRole("root"),
		idempotent(),
		validate("json", staffReasonSchema),
		async (c) =>
			c.json(
				await staffCancel(actorOf(c), c.req.valid("json").reason, new Date())
			)
	);
