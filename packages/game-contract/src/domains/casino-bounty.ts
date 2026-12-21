// Bounty claims and their heads (titantf/titan#52). The killer collects every
// open bounty on the victim and keeps the victim's head as a trophy: the head
// of the class the victim died as, in the cosmetics they wore as that class
// (their last `players.look`), frozen at the kill. The site draws it on the
// Bounties board and on the hunter's profile.
// After changing this file run `bun run game:gen-docs`.
import { z } from "zod";

import { SteamId64 } from "../common";
import { LOOK_CLASSES } from "./players-chat";

export const BountyClaimPayload = z.object({
	/** The victim's class at the kill. Without it (older plugins) no head is taken. */
	victimClass: z.enum(LOOK_CLASSES).optional(),
	victimSteamId: SteamId64,
	/** The victim's team at the kill: the team colour of the head's paints. */
	victimTeam: z.enum(["red", "blu"]).optional(),
});
export type BountyClaimPayload = z.infer<typeof BountyClaimPayload>;

export const BountyClaimResult = z.object({
	balanceCents: z.number().int(),
	bounties: z.number().int(),
	claimedCents: z.number().int(),
	/** Whether this claim took a head (the plugin sent the victim's class). */
	head: z.boolean(),
	/** Heads the killer has taken so far, this one included. */
	heads: z.number().int(),
	victimSteamId: SteamId64,
});
export type BountyClaimResult = z.infer<typeof BountyClaimResult>;
