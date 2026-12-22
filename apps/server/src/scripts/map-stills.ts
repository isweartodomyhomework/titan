/**
 * Map stills backfill (titantf/titan#969): a sharp picture for every map from
 * its Steam Workshop screenshots or the TF2 Wiki, saved as a `scraped`
 * MapShot on the media bucket (WebP, up to 2560 px). The best one becomes the
 * map's cover unless staff uploaded a picture. Steam and the Wiki are asked
 * one request a second. Runs in GitHub Actions (.github/workflows/map-stills.yml),
 * never against production from a dev PC.
 *   bun run --cwd apps/server maps:stills                   dry run: reads, measures, writes nothing
 *   bun run --cwd apps/server maps:stills --write           saves the stills
 *   bun run --cwd apps/server maps:stills --write --force cp_foo pl_bar
 * Settings (environment): DATABASE_URL; with --write also MEDIA_S3_ENDPOINT,
 * MEDIA_S3_ACCESS_KEY_ID, MEDIA_S3_SECRET_ACCESS_KEY, MEDIA_S3_BUCKET and
 * MEDIA_PUBLIC_URL (the same names as the server's .env.schema).
 * Exit 0: done (maps without a picture are listed); 1: a map failed; 2: setup.
 */
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { mapRef } from "../services/maps/stills/rules";
import { runStills } from "../services/maps/stills/run";
import { mediaBucketFrom } from "../services/maps/stills/store";
import { loadTargets } from "../services/maps/stills/targets";

const ROOT = resolve(import.meta.dir, "../../../..");

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: { force: { type: "boolean" }, write: { type: "boolean" } },
});
const write = values.write === true;

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
	console.error("map-stills: DATABASE_URL is not set");
	process.exit(2);
}
const bucket = write ? mediaBucketFrom(process.env) : null;
if (write && !bucket) {
	console.error(
		"map-stills: --write needs MEDIA_S3_ENDPOINT, MEDIA_S3_ACCESS_KEY_ID, MEDIA_S3_SECRET_ACCESS_KEY, MEDIA_S3_BUCKET and MEDIA_PUBLIC_URL"
	);
	process.exit(2);
}

console.log(
	`map-stills: target ${describeMongoUrl(databaseUrl)}${write ? "" : " (dry run)"}`
);
await createDb(
	{ DATABASE_URL: databaseUrl, NODE_ENV: "production" },
	{
		appName: "hype-map-stills",
		autoCreate: false,
		autoIndex: false,
		requireReplicaSet: false,
	}
);
await bucket?.probe();

const only = new Set(
	positionals.flatMap((name) => {
		const ref = mapRef(name);
		return ref ? [ref.name] : [];
	})
);
const targets = (await loadTargets(ROOT)).filter(
	(ref) => only.size === 0 || only.has(ref.name)
);
const summary = await runStills(targets, {
	bucket,
	force: values.force === true,
	log: (line) => console.log(line),
});
await mongoose.disconnect();

if (summary.missing.length > 0) {
	console.log(`Needs a picture (${summary.missing.length}):`);
	console.log(`  ${summary.missing.join(" ")}`);
}
console.log(
	`✓ ${targets.length} maps: ${summary.saved} ${write ? "saved" : "to save"}, ${summary.unchanged} unchanged, ${summary.skipped} skipped, ${summary.missing.length} without a picture, ${summary.failed.length} failed`
);
if (summary.failed.length > 0) {
	console.log(`Failed: ${summary.failed.join(" ")}`);
	process.exit(1);
}
