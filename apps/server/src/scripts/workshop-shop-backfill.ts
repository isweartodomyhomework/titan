/**
 * One-off for #646: list in the shop the item submissions accepted in the
 * workshop before an accept did so. See
 * services/inventory/staff-items/workshop-backfill.
 *   bun src/scripts/workshop-shop-backfill.ts                       dry run: counts only
 *   bun src/scripts/workshop-shop-backfill.ts --apply --actor <id>  list them
 * `--actor` is the user id of the staff member the item history names.
 * Safe to run twice. Prints counts only.
 */
import { createDb, mongoose, ProfileModel, UserModel } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import type { ItemActor } from "../services/inventory/staff-items/audit";
import { backfillWorkshopListings } from "../services/inventory/staff-items/workshop-backfill";
import { isModerator } from "../services/workshop/common";

const apply = process.argv.includes("--apply");
const actorAt = process.argv.indexOf("--actor");
const actorId = actorAt > 0 ? process.argv[actorAt + 1] : undefined;

console.log(
	`workshop-shop-backfill: ${apply ? "APPLY" : "dry run"}, target ${describeMongoUrl(ENV.DATABASE_URL)}`
);
await createDb(ENV, {
	appName: "hype-workshop-shop-backfill",
	// a one-off: never create a missing model collection on the target
	autoCreate: false,
	autoIndex: false,
});

async function loadActor(id: string | undefined): Promise<ItemActor> {
	const user = id
		? await UserModel.findById(id, { name: 1, role: 1, steamId: 1 }).lean<{
				name?: string;
				role?: string;
				steamId?: string;
			}>()
		: null;
	if (!(id && user && isModerator(user.role))) {
		throw new Error("--apply needs --actor <user id> of a staff member");
	}
	const profile = await ProfileModel.findOne({ userId: id }, { name: 1 }).lean<{
		name?: string;
	}>();
	return {
		id,
		isRoot: true,
		name: profile?.name || user.name || "staff",
		role: user.role ?? "",
		steamId: user.steamId ?? null,
	};
}

try {
	const actor = apply ? await loadActor(actorId) : undefined;
	const counts = await backfillWorkshopListings({ actor, apply });
	console.log(
		JSON.stringify({ counts, mode: apply ? "apply" : "dry-run" }, null, 2)
	);
} finally {
	await mongoose.disconnect();
}
