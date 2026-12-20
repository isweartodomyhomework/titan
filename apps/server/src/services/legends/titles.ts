// The titles of Defeat the 7 Legends (#775), through the titles-as-items
// grants (services/titles/grants.ts): one copy in the inventory and one
// notification per player, once. A second grant answers `held` and changes
// nothing, so a retried payout never pays twice.
// - "Legend Slayer": a contributor tier (Bronze or better) on a legend that
//   fell;
// - "Legend of Titan": helped beat all seven (the crest's players).
import type { mongoose } from "@hype/db";

import { logGameError } from "../game/core/log";
import { ensureGrant, ensureTitleDefinition } from "../titles/grants";

type Id = mongoose.Types.ObjectId;

export interface LegendTitle {
	color: string;
	key: string;
	text: string;
}

export const LEGEND_SLAYER_TITLE: LegendTitle = {
	color: "#e7b53b",
	key: "event.legend-slayer",
	text: "Legend Slayer",
};

export const LEGEND_OF_TITAN_TITLE: LegendTitle = {
	color: "#d9a441",
	key: "event.legend-of-titan",
	text: "Legend of Titan",
};

/**
 * Give `title` to every player in `userIds` who does not hold it. Throws
 * when a grant failed, so the caller does not mark the payout done and the
 * `legends-settle` job retries (the players paid already answer `held`).
 */
export async function grantLegendTitle(
	title: LegendTitle,
	userIds: readonly Id[]
): Promise<number> {
	const unique = [...new Map(userIds.map((id) => [String(id), id])).values()];
	if (unique.length === 0) {
		return 0;
	}
	await ensureTitleDefinition(title);
	let granted = 0;
	let failed = 0;
	for (const userId of unique) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per player
			const res = await ensureGrant({
				key: title.key,
				source: "legends",
				userId,
			});
			granted += res.status === "granted" ? 1 : 0;
		} catch (error) {
			failed += 1;
			logGameError(`[legends] title ${title.key} grant failed`, error);
		}
	}
	if (failed > 0) {
		throw new Error(`${failed} ${title.key} grants failed`);
	}
	return granted;
}
