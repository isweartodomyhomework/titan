// The legacy medals (flair kind `badge`): who holds which is read from the
// Titan 2 roster (`LegacyVeteranModel`, filled only by packages/migrate),
// never stored as an unlock and never written by a request. A roster entry's
// own medal is Titan 1 without a join date, Titan 2 Legacy with the year it
// joined (`legacyBadgeOf`, `@hype/contracts/flair-legacy`). A Titan 1 veteran
// came over to Titan 2 too, so they also hold the Titan 2 Legacy medal, with
// no year (#1331).
import {
	LEGACY_BADGE_TITAN1,
	LEGACY_BADGE_TITAN2,
	legacyBadgeOf,
} from "@hype/contracts/flair-catalog";
import { LegacyVeteranModel } from "@hype/db";

/** The medal a player holds and its year (null for Titan 1). */
export interface LegacyBadge {
	id: string;
	year: number | null;
}

/** The player's roster entry (null join date for Titan 1), or null when they were not on Titan 2 (one indexed lookup). */
export async function legacyRosterEntry(
	steamId: string
): Promise<{ joinedAt: Date | null } | null> {
	if (!steamId) {
		return null;
	}
	const row = await LegacyVeteranModel.findOne(
		{ steamId },
		{ _id: 0, joinedAt: 1 }
	).lean<{ joinedAt?: Date | null }>();
	return row ? { joinedAt: row.joinedAt ?? null } : null;
}

/** The player's legacy medal, or null when they were not on Titan 2. */
export async function heldLegacyBadge(
	steamId: string
): Promise<LegacyBadge | null> {
	const row = await legacyRosterEntry(steamId);
	return row ? legacyBadgeOf(row.joinedAt) : null;
}

/**
 * Every legacy medal the player may wear: their own, plus the Titan 2 Legacy
 * medal (no year) for a Titan 1 veteran. Empty when they were not on Titan 2.
 */
export async function heldLegacyBadges(
	steamId: string
): Promise<LegacyBadge[]> {
	const own = await heldLegacyBadge(steamId);
	if (!own) {
		return [];
	}
	return own.id === LEGACY_BADGE_TITAN1
		? [own, { id: LEGACY_BADGE_TITAN2, year: null }]
		: [own];
}
