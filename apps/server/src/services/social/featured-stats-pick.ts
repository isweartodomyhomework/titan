// The checks of a featured stats choice (#963) before it is saved: at most
// six, each once, each a stat this version knows, none the player's privacy
// settings hide. No database: the route and the tests share it.
import {
	FEATURED_STATS_MAX,
	type FeaturedStatKey,
	type FeaturedStatsPrivacy,
	isFeaturedStatKey,
	isPrivateStat,
} from "@hype/contracts/featured-stats";

import { HttpError } from "../../lib/errors";

/**
 * The choice as it is saved, in the player's order. Throws 400
 * VALIDATION_ERROR (too many, a repeat or an unknown key, `details.keys`) or
 * 403 STAT_PRIVATE (a stat the privacy settings hide, `details.keys`).
 */
export function checkFeaturedPick(
	stats: readonly string[],
	privacy: FeaturedStatsPrivacy | null | undefined
): FeaturedStatKey[] {
	if (stats.length > FEATURED_STATS_MAX) {
		throw new HttpError(
			400,
			"VALIDATION_ERROR",
			`Pick at most ${FEATURED_STATS_MAX} stats.`
		);
	}
	const repeated = stats.filter((key, i) => stats.indexOf(key) !== i);
	if (repeated.length > 0) {
		throw new HttpError(400, "VALIDATION_ERROR", "Pick each stat once.", {
			keys: [...new Set(repeated)],
		});
	}
	const unknown = stats.filter((key) => !isFeaturedStatKey(key));
	if (unknown.length > 0) {
		throw new HttpError(400, "VALIDATION_ERROR", "Unknown stat.", {
			keys: unknown,
		});
	}
	const hidden = stats.filter((key) => isPrivateStat(key, privacy));
	if (hidden.length > 0) {
		throw new HttpError(
			403,
			"STAT_PRIVATE",
			"Your privacy settings hide this stat, so it can't be featured.",
			{ keys: hidden }
		);
	}
	return stats.filter(isFeaturedStatKey);
}
