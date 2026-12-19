// A player's Titan 3 ID card (#967): their number (order of first sign-in,
// @hype/db/lib/member-numbers), its finish, name and role. Public on every
// profile; a private profile hides only the date of the first sign-in.
import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	type MemberCardResponse,
	memberFinish,
} from "@hype/contracts/member-card";
import { UserModel } from "@hype/db";
import { memberTotal } from "@hype/db/lib/member-numbers";

import { isPlusActive, USER_BADGE_LABELS, userBadge } from "../core/user-cards";
import { loadProfileDoc } from "./profiles";

export async function memberCardOf(
	steamId: string
): Promise<MemberCardResponse> {
	const profile = await loadProfileDoc(steamId);
	const [user, total] = await Promise.all([
		UserModel.findById(profile.userId)
			.select({ createdAt: 1, memberNumber: 1, name: 1, role: 1 })
			.lean(),
		memberTotal(),
	]);
	const number =
		typeof user?.memberNumber === "number" ? user.memberNumber : null;
	const badge = userBadge(user?.role, isPlusActive(profile.plusUntil));
	const hidden = Boolean(profile.settings?.privateProfile);
	return {
		finish: number === null ? null : memberFinish(number),
		firstSignInAt:
			hidden || !user?.createdAt ? null : user.createdAt.toISOString(),
		name: plainPlayerName(profile.name || user?.name) || "Unknown",
		number,
		role: badge ? USER_BADGE_LABELS[badge] : "Player",
		steamId: profile.steamId,
		total: Math.max(total, number ?? 0),
	};
}
