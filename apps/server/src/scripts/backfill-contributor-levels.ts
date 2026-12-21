/**
 * Contributor levels at launch (#676): count every linked GitHub account's
 * past merged pull requests and completed issues in the public titantf
 * repositories (services/github/contributor-levels.ts), the same count the
 * 6-hour `github-contributors` job runs.
 *   bun run --cwd apps/server github:backfill-levels            dry run: counts only
 *   bun run --cwd apps/server github:backfill-levels --write    stores the counts
 * Safe to run again: every run counts everything from scratch and writes the
 * same numbers. Uses GITHUB_SYNC_TOKEN when set (faster: 30 searches a minute
 * instead of 10).
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { syncContributorLevels } from "../services/github/contributor-levels";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

console.log(
	`backfill-contributor-levels: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}, ${ENV.GITHUB_SYNC_TOKEN ? "with" : "without"} GITHUB_SYNC_TOKEN`
);
await createDb(ENV, {
	appName: "hype-backfill-contributor-levels",
	autoIndex: false,
});
try {
	const r = await syncContributorLevels({ write });
	const levels = Object.entries(r.levels)
		.sort(([a], [b]) => Number(a) - Number(b))
		.map(([level, n]) => `level ${level}: ${n}`)
		.join(", ");
	console.log(`  accounts by level: ${levels || "none"}`);
	console.log(
		`✓ ${r.checked} linked GitHub accounts, ${r.changed} with new counts, ${r.skipped} skipped (no searchable login), ${write ? `${r.written} rows written` : "nothing written"}`
	);
} finally {
	await mongoose.disconnect();
}
