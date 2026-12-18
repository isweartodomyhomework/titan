// Game domain: items — scheduled jobs (aggregated by apps/server/src/jobs/pkg-game.ts).
import { defineJob, type Job } from "../../../jobs/types";
import { LOOT_WATCH_WINDOW_MS, SUPPLY_PLUGIN, watchLoot } from "./loot-watch";

/**
 * Hourly: a server with players and no drops at all for 3 h has lost its
 * supply plugin (titantf/titan#850). Opens a `lootSilent` game alert and pages
 * staff; the alert resolves itself when loot flows again.
 */
const lootWatch = defineJob({
	name: "game-loot-watch",
	async run(ctx) {
		const rows = await watchLoot(ctx.startedAt);
		const silent = rows.filter((row) => row.silent);
		if (silent.length > 0) {
			await ctx.alert(
				"loot-silent",
				`No loot for ${LOOT_WATCH_WINDOW_MS / 3_600_000} h while players were on (${silent
					.map((row) => row.alias || row.serverId)
					.join(", ")}): check that ${SUPPLY_PLUGIN} is loaded`,
				{ servers: silent }
			);
		}
		return { servers: rows };
	},
	schedule: "23 * * * *",
});

export const itemsGameJobs: Job[] = [lootWatch];
