// Area consumables last 60 seconds (#896, titan-consumables/aoe.sp). The
// catalog descriptions of the six items (and their variants, which share the
// function) were written for the old 10 to 20 second durations ("Lasts 10
// seconds.", "Wears off after 15 seconds."). The ensure-released-items job
// rewrites that one sentence to 60 seconds; the rest of each description and
// any other staff edit stays. Once every description says 60 seconds, a run
// is a single read that finds nothing.
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";

export const AREA_CONSUMABLE_SECONDS = 60;

/** The `Aoe_Define` items of titan-consumables/aoe.sp. */
export const AREA_CONSUMABLE_FUNCTIONS = [
	"Item_AbyssBreak",
	"Item_Anomaly",
	"Item_BeastSoul",
	"Item_EternalMidnight",
	"Item_MagicCircle",
	"Item_PandorasCamp",
] as const;

const DURATION_SENTENCE = /\b(Lasts|Wears off after) \d+ seconds\./gu;

/** Descriptions that still state another duration (Mongo regex). */
const STALE_DURATION = `\\b(Lasts|Wears off after) (?!${AREA_CONSUMABLE_SECONDS} )\\d+ seconds\\.`;

/** The description with its duration sentence set to `seconds`. */
export function withAreaDuration(
	description: string,
	seconds = AREA_CONSUMABLE_SECONDS
): string {
	return description.replace(
		DURATION_SENTENCE,
		(_sentence, lead: string) => `${lead} ${seconds} seconds.`
	);
}

/** Rewrites the stale duration sentences. Returns how many items changed. */
export async function fixAreaConsumableDurations(): Promise<number> {
	const rows = await StoreItemModel.find(
		{
			description: { $regex: STALE_DURATION },
			function: { $in: [...AREA_CONSUMABLE_FUNCTIONS] },
		},
		{ description: 1 }
	).lean();
	let changed = 0;
	for (const row of rows) {
		const before = row.description ?? "";
		const after = withAreaDuration(before);
		if (after === before) {
			continue;
		}
		// The description it was read with: a staff edit in between wins.
		// biome-ignore lint/performance/noAwaitInLoops: at most a dozen rows, once
		const result = await StoreItemModel.updateOne(
			{ _id: row._id, description: before },
			{ $set: { description: after } }
		);
		changed += result.modifiedCount;
	}
	if (changed > 0) {
		invalidateStoreCatalog();
	}
	return changed;
}
