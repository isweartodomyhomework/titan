/**
 * One-off (#879): give Titan+ payments imported from the old site their
 * months, so the loyalty crest counts them
 * (services/commerce/plus-loyalty-backfill.ts). Moves nothing else.
 *   bun run --cwd apps/server plus:backfill-loyalty            dry run: counts only
 *   bun run --cwd apps/server plus:backfill-loyalty --write    writes the months
 * Safe to run twice: only imported rows still at 0 months are written.
 */
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { backfillLoyaltyMonths } from "../services/commerce/plus-loyalty-backfill";

const { values } = parseArgs({ options: { write: { type: "boolean" } } });
const write = values.write === true;

const tiers = (t: Record<string, number>) =>
	Object.entries(t)
		.map(([tier, n]) => `${tier} ${n}`)
		.join(", ");

console.log(
	`backfill-plus-loyalty: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-backfill-plus-loyalty",
	autoIndex: false,
});
const r = await backfillLoyaltyMonths({ write });
await mongoose.disconnect();
console.log(
	`  rows ${r.rows}: ${r.fromPost} from a feed post, ${r.estimated} estimated, ${r.monthsAdded} months in all`
);
console.log(
	`  estimate vs posts: ${r.estimateCheck.exact} exact, ${r.estimateCheck.higher} higher, ${r.estimateCheck.lower} lower`
);
console.log(`  crests before: ${tiers(r.tiers.before)}`);
console.log(`  crests after:  ${tiers(r.tiers.after)}`);
for (const s of r.samples) {
	console.log(`  user ${s.userId}: ${s.before} -> ${s.after} months`);
}
console.log(
	`✓ ${r.membersChecked} members read, ${r.membersChanged} change, ${write ? `${r.updated} rows written` : "nothing written"}`
);
