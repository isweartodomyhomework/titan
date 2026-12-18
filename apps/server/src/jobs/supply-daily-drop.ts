// Supply Store daily rotation (services/commerce/supply/daily-drop.ts): at
// 00:00 UTC the day's drop and deals go on sale. Every minute so a replica
// that was down at midnight catches up; a day that has its rotation costs one
// index lookup, and the unique day keeps it to one rotation per day.
import { ensureDailyDrop } from "../services/commerce/supply/daily-drop";
import { defineJob } from "./types";

export const supplyDailyDrop = defineJob({
	name: "commerce-supply-daily-drop",
	async run(ctx) {
		const result = await ensureDailyDrop();
		if (result.created) {
			ctx.log("put the Supply Store daily rotation on sale", { ...result });
		}
		return { ...result };
	},
	schedule: "* * * * *", // every minute
});
