// Work package: events
// Legacy: event_report_hourly.php (events starting within the next hour). The
// delayed job queue runs it an hour before each event (jobs/stream/arm-rules.ts);
// the schedule is the backstop. The 30 and 5 minute posts are in ./pkg-events.ts.
import { reportStartingSoon } from "../services/events/reports";
import { defineJob } from "./types";

export const job = defineJob({
	name: "event-report-hourly",
	async run(ctx) {
		// Idempotent: each event and start time is claimed once (kind "hourly").
		const result = await reportStartingSoon("hourly", new Date());
		if (result.events.length > 0) {
			ctx.log("announced events starting in an hour", { ...result });
		}
		return result;
	},
	schedule: "*/5 * * * *",
	timeoutMs: 5 * 60_000,
});
