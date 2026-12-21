// The family medals' progress (titantf/titan#769): what the medal collection
// (/inventory/medals) needs to show which contributor, donor, years, Smissmas,
// Secret Santa, challenge and contract medals a player has, and how far they
// are from the next. GET /api/medals/progress, the signed-in player's own.
import { z } from "zod";

import { CLASS_TIERS } from "./contract-time";

export const medalProgressSchema = z.object({
	/** Smissmas advent doors opened, per calendar year, oldest first. */
	advent: z.array(
		z.object({ doors: z.number().int().min(0), year: z.number().int() })
	),
	/** Challenge sets with every challenge done. */
	challengeSets: z.number().int().min(0),
	/** GitHub commits to titantf's public repos (the linked account's last sync). */
	commits: z.number().int().min(0),
	/** Class contract ranks with at least one contract finished. */
	contractRanks: z.array(z.enum(CLASS_TIERS)),
	/**
	 * Everything given, in US cents: card payments (other currencies at the
	 * stored rate of the day) and items given to the trade bot.
	 */
	donatedCents: z.number().int().min(0),
	/**
	 * When they first joined Titan (ISO): their account here, or the Titan 2
	 * roster's join date when that is earlier.
	 */
	memberSince: z.string().nullable(),
	/** The first Secret Santa year of each step, or null. */
	santa: z.object({
		gave: z.number().int().nullable(),
		joined: z.number().int().nullable(),
		opened: z.number().int().nullable(),
	}),
});
export type MedalProgress = z.infer<typeof medalProgressSchema>;

/** Whole years from `since` to `now` (birthday rule, UTC). */
export function yearsBetween(since: Date, now: Date): number {
	let years = now.getUTCFullYear() - since.getUTCFullYear();
	const before =
		now.getUTCMonth() < since.getUTCMonth() ||
		(now.getUTCMonth() === since.getUTCMonth() &&
			now.getUTCDate() < since.getUTCDate());
	if (before) {
		years -= 1;
	}
	return Math.max(0, years);
}
