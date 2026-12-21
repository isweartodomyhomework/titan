// Accounts left out of the seasons by staff (#753): `user.seasonExcluded`,
// set from the admin user page (staff automation accounts such as a proof bot).
// They are not on the season boards (global, country, "around you"), have no
// season rank, get no placement or rank badge and are never paid a top 100
// place: ranks run over the other players, so the next player moves up. Their
// `season_players` rows (season XP, level, stats) are kept as they are.
import { mongoose, UserModel } from "@hype/db";

import { logStaffAction, type StaffActor } from "../../admin/logs";
import { cached, clearCache } from "../../stats/cache";

type ObjectId = mongoose.Types.ObjectId;

/** Same as the live boards: a flag shows on every board within a minute. */
const EXCLUDED_TTL_MS = 60_000;

async function readExcluded(): Promise<string[]> {
	const rows = await UserModel.find({ seasonExcluded: true }, { _id: 1 })
		.lean<{ _id: ObjectId }[]>()
		.exec();
	return rows.map((r) => String(r._id));
}

/**
 * The user ids left out of the seasons. `fresh` reads the database (the
 * freeze and the payout); the boards use a short cache.
 */
export async function seasonExcludedIds(
	opts: { fresh?: boolean } = {}
): Promise<ObjectId[]> {
	const ids = opts.fresh
		? await readExcluded()
		: await cached("seasons:excluded", EXCLUDED_TTL_MS, readExcluded);
	return ids.map((id) => new mongoose.Types.ObjectId(id));
}

/** A query filter that leaves out these users (none: no filter). */
export const withoutExcluded = (
	ids: ObjectId[]
): { userId?: { $nin: ObjectId[] } } =>
	ids.length > 0 ? { userId: { $nin: ids } } : {};

/**
 * Leave a user out of the seasons, or put them back, with the staff reason in
 * the staff log. False: no such user. Clears the season caches so the boards
 * change at once on this server.
 */
export async function setSeasonExcluded(
	actor: StaffActor,
	target: { id: string; label: string },
	input: { excluded: boolean; reason: string }
): Promise<boolean> {
	const res = await UserModel.updateOne(
		{ _id: target.id },
		{
			$set: {
				seasonExcluded: input.excluded,
				seasonExcludedReason: input.reason,
			},
		}
	);
	if (res.matchedCount === 0) {
		return false;
	}
	await logStaffAction(
		actor,
		input.excluded
			? `left ${target.label} out of season standings and rewards (${input.reason})`
			: `put ${target.label} back in season standings and rewards (${input.reason})`
	);
	clearCache("seasons:");
	return true;
}
