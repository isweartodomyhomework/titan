/**
 * One-off at the game update that sends `play_time` (#726): credit the play
 * time players already had to "Home for the Holidays" (Smissmas 2026), one
 * point per full minute on RED or BLU (AFK included), from the daily play
 * buckets (services/challenges/season-play-time.ts).
 *   bun run --cwd apps/server challenges:credit-play-time --until 2026-12-18
 *       dry run: counts only
 *   bun run --cwd apps/server challenges:credit-play-time --until 2026-12-18 --write
 * `--until` is the UTC day the game update went live (not counted). Each
 * player is credited once: a second run changes nothing.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { creditSeasonPlayTime } from "../services/challenges/season-play-time";

const { values } = parseArgs({
	options: { until: { type: "string" }, write: { type: "boolean" } },
});
const write = values.write === true;
if (!values.until) {
	console.error("--until YYYY-MM-DD (the UTC day the game update went live)");
	process.exit(1);
}

console.log(
	`credit-season-play-time: target ${describeMongoUrl(ENV.DATABASE_URL)}, days before ${values.until}${write ? "" : " (dry run)"}`
);
await createDb(ENV, { appName: "hype-credit-play-time", autoIndex: false });
const result = await creditSeasonPlayTime({ until: values.until, write });
await mongoose.disconnect();
if (result.skipped) {
	console.log(`nothing to do: ${result.skipped}`);
} else {
	console.log(
		`✓ ${result.scanned} active rows read, ${result.credited} ${write ? "credited" : "to credit"} (${result.points} points), ${result.alreadyCredited} credited before`
	);
}
