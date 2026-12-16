// Work package: events — extra scheduled jobs owned by this package (append here).
import { reportStartingSoon, startDailyRaid } from "../services/events/reports";
import { adventJobs } from "./pkg-advent";
import { secretSantaJobs } from "./secret-santa";
import { defineJob, type Job } from "./types";

/** Legacy dailyraid.php: pick a new 2x gems/XP gamemode every day. */
const dailyRaid = defineJob({
	name: "daily-raid",
	async run(ctx) {
		// Idempotent: one raid per UTC day (unique DailyRaid.day).
		const { created, raid } = await startDailyRaid(new Date());
		ctx.log(created ? "daily raid started" : "daily raid already set", {
			gamemode: raid?.gamemode,
		});
		return { created, gamemode: raid?.gamemode ?? null };
	},
	schedule: "1 0 * * *", // daily 00:01 UTC
	timeoutMs: 5 * 60_000,
});

/**
 * "Starting soon" again, half an hour and five minutes before an event. Run by
 * the delayed job queue at those moments (./stream/arm-rules.ts); the schedule
 * is the backstop. Idempotent: each event and start time is claimed once.
 */
export const eventReportHalfHour = defineJob({
	name: "event-report-30min",
	async run(ctx) {
		const result = await reportStartingSoon("half-hour", new Date());
		if (result.events.length > 0) {
			ctx.log("announced events starting in 30 minutes", { ...result });
		}
		return result;
	},
	schedule: "*/5 * * * *",
	timeoutMs: 60_000,
});

export const eventReportFiveMinutes = defineJob({
	name: "event-report-5min",
	async run(ctx) {
		const result = await reportStartingSoon("five-minutes", new Date());
		if (result.events.length > 0) {
			ctx.log("announced events starting in 5 minutes", { ...result });
		}
		return result;
	},
	schedule: "*/5 * * * *",
	timeoutMs: 60_000,
});

// The seasonal event jobs (advent calendar: ./pkg-advent.ts, Secret Santa:
// ./secret-santa.ts) are registered here because jobs/index.ts is on the
// long-file baseline and must not grow.
export const eventsJobs: Job[] = [
	dailyRaid,
	eventReportHalfHour,
	eventReportFiveMinutes,
	...adventJobs,
	...secretSantaJobs,
];
