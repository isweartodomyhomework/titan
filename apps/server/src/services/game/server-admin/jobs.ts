// Game domain: server-admin — scheduled jobs (aggregated by apps/server/src/jobs/pkg-game.ts).
import { defineJob, type Job } from "../../../jobs/types";
import { purgeEndedIpBans } from "./ip-bans";

const ipBansPurge = defineJob({
	name: "ip-bans-purge",
	run: async ({ log }) => {
		const deleted = await purgeEndedIpBans();
		if (deleted > 0) {
			log(`deleted ${deleted} ended IP bans`);
		}
		return { deleted };
	},
	schedule: "25 4 * * *",
});

export const serverAdminGameJobs: Job[] = [ipBansPurge];
