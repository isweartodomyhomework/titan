/**
 * GET /api/social/profiles/:steamId/card: a player's Titan 3 ID card (#967).
 * The number is the order of their first sign-in to titan.tf, stored once
 * (`user.memberNumber`) and never reused. Shared by the server (OpenAPI
 * response), the profile chip and dialog, and the link preview image.
 */
import { z } from "zod";

/** The card's metal: rarer for earlier players. */
export const MEMBER_FINISHES = ["gold", "silver", "steel"] as const;
export type MemberFinish = (typeof MEMBER_FINISHES)[number];

/** Gold for #1 to #100, silver for #101 to #1000, steel after that. */
export function memberFinish(number: number): MemberFinish {
	if (number <= 100) {
		return "gold";
	}
	return number <= 1000 ? "silver" : "steel";
}

/** `7` → `"007"`: at least three digits, never cut. */
export const padMemberNumber = (number: number): string =>
	String(number).padStart(3, "0");

export const memberCardResponseSchema = z.object({
	/** Null until the player has a number. */
	finish: z.enum(MEMBER_FINISHES).nullable(),
	/** First sign-in (ISO 8601); null on a private profile. */
	firstSignInAt: z.string().nullable(),
	/** The display name without colour codes or tags. */
	name: z.string(),
	/**
	 * Titan 3 number, from 1. Null until it is handed out (a new sign-in gets
	 * it within seconds; the backfill numbers players from before it).
	 */
	number: z.number().int().min(1).nullable(),
	/** "Player", "Titan+", "Mod", "Admin" or "Chief Admin" (the site's badge). */
	role: z.string(),
	steamId: z.string(),
	/** Numbers handed out so far: "No. 12 of <total>". */
	total: z.number().int().min(0),
});
export type MemberCardResponse = z.infer<typeof memberCardResponseSchema>;
