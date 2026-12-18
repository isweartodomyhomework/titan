// XP for the arcade games (Titan Farm harvests, Fort Fortune maps): career XP
// inside the caller's transaction, written to the XP ledger with what caused
// it. A game event also reports it to the game API (server budget and hot
// snapshot values).
import type { mongoose } from "@hype/db";

import { careerHotValues, MILLI_XP, raiseCareerXp } from "./career-xp";
import type { XpLedgerLine } from "./xp-ledger";

export interface XpGameHooks {
	budget: (field: "xpOut", n: number) => void;
	hot: (path: string, value: number) => void;
}

/**
 * Adds `xp`, times the player's rebirth boost, to the profile's score. Returns
 * the XP added, null when the user has no profile.
 */
export async function grantProfileXp(
	userId: mongoose.Types.ObjectId,
	xp: number,
	line: XpLedgerLine,
	session: mongoose.ClientSession,
	game?: XpGameHooks
): Promise<number | null> {
	const career = await raiseCareerXp({
		line,
		milliXp: xp * MILLI_XP,
		session,
		userId,
	});
	if (!career) {
		return null;
	}
	if (game) {
		game.budget("xpOut", career.xp);
		for (const [path, value] of careerHotValues(career)) {
			game.hot(path, value);
		}
	}
	return career.xp;
}
