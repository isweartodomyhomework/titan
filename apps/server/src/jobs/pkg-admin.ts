// Work package: admin — extra scheduled jobs owned by this package (append here).
//
// Staff role expiry is handled by the core `core-expire-role-grants` job:
// staff roles live in RoleGrant (see services/admin/staff.ts), so there is a
// single expiry job.
import { sweepBanReviews } from "../services/admin/ban-review-sweep";
import { sweepEventHostXp } from "../services/admin-xp/sweep-events";
import { sweepServerIssueXp } from "../services/admin-xp/sweep-server-issues";
import { defineJob, type Job } from "./types";

/**
 * Staff votes on bans: end cases whose ban ran out, remind voters who have
 * not voted after 48 hours, and tell root about votes overdue after 7 days
 * (services/admin/ban-review-sweep.ts). A stalled vote never lifts a ban.
 */
export const banReviewSweep = defineJob({
	name: "admin-ban-review-sweep",
	async run(ctx) {
		const result = await sweepBanReviews();
		ctx.log("swept open ban reviews", { ...result });
		return result;
	},
	schedule: "23 * * * *", // hourly
});

/**
 * Admin XP for hosting events (#1164): an approved event that ended in the
 * last week pays its staff host once it ran with players on a titan server
 * (services/admin-xp/sweep-events.ts).
 */
export const adminXpEventSweep = defineJob({
	name: "admin-xp-event-hosts",
	async run(ctx) {
		const result = await sweepEventHostXp(ctx.startedAt);
		ctx.log("paid event hosts", { ...result });
		return result;
	},
	schedule: "41 * * * *", // hourly
});

/**
 * Admin XP for game server issues (#1164): a staff member's bug ticket whose
 * GitHub issue was closed as fixed pays them; reopened takes it back
 * (services/admin-xp/sweep-server-issues.ts). Off without GITHUB_ISSUES_TOKEN.
 */
export const adminXpServerIssueSweep = defineJob({
	name: "admin-xp-server-issues",
	async run(ctx) {
		const result = await sweepServerIssueXp({ signal: ctx.signal });
		ctx.log("checked server issues", { ...result });
		return result;
	},
	schedule: "47 * * * *", // hourly
});

export const adminJobs: Job[] = [
	banReviewSweep,
	adminXpEventSweep,
	adminXpServerIssueSweep,
];
