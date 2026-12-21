/**
 * Admin XP backfill (#1202): rebuild staff XP from past moderation and admin
 * work with the live rules (services/admin-xp/backfill.ts). No
 * notifications; one summary line per run (here, in the staff log and the
 * server log), then a quiet rank title sync.
 *   bun run --cwd apps/server admin-xp:backfill                     dry run: counts only
 *   bun run --cwd apps/server admin-xp:backfill --write             writes the rows
 *   bun run --cwd apps/server admin-xp:backfill --write --since 2026-09-01
 * In the server image: env-from-files bun dist/backfill-admin-xp.mjs [--write]
 * Safe to rerun: every row uses the live hook's ledger key, so a rerun or an
 * action the live hooks already paid writes nothing.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { runAdminXpBackfill } from "../services/admin-xp/backfill";

const { values } = parseArgs({
	options: { since: { type: "string" }, write: { type: "boolean" } },
});
const write = values.write === true;
const since = values.since ? new Date(`${values.since}T00:00:00Z`) : null;
if (since && Number.isNaN(since.getTime())) {
	console.error(
		`backfill-admin-xp: --since wants YYYY-MM-DD, got "${values.since}"`
	);
	process.exit(1);
}

console.log(
	`backfill-admin-xp: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}${since ? ` since ${since.toISOString().slice(0, 10)}` : ""}`
);
await createDb(ENV, { appName: "hype-backfill-admin-xp", autoIndex: false });
try {
	const summary = await runAdminXpBackfill({ since, write });
	console.log(summary.line);
} finally {
	await mongoose.disconnect();
}
