// Admin rank titles (#945, #1164): one title per admin XP rank, Recruit to
// Paragon, named and coloured like the rank badge (contracts/admin-xp.ts).
// A current staff member with admin XP holds exactly their rank's title, the
// rank their badge shows (../admin-xp/badge.ts): a rank-up swaps it for the
// next one, and leaving staff (or falling to 0 XP) takes it back. Nothing
// here equips a title.
//
// ./role-sync.ts grants and takes them back with the other role titles; this
// file says who should hold which. Admin XP moves the rank between the
// 15-minute runs too: the ledger (../admin-xp/ledger.ts) calls
// syncRoleTitlesSoon when a grant or take-back changes the rank.
//
// The role titles' backfill ran before these titles existed, so they have a
// one-time backfill of their own (ADMIN_RANK_TITLE_BACKFILL_ID): silent
// grants to the staff who already have a rank. Until it ran, the per-player
// sync leaves rank titles alone.
import { staffRoleQuery } from "@hype/auth";
import {
	ADMIN_RANK_COLORS,
	ADMIN_RANK_NAMES,
	ADMIN_RANKS,
	type AdminRank,
	adminLevelForXp,
	adminRankForLevel,
} from "@hype/contracts/admin-xp";
import { type mongoose, UserModel } from "@hype/db";

import { adminXpTotals } from "../admin-xp/badge";
import type { TitleDefinitionInput } from "./grants";

type ObjectId = mongoose.Types.ObjectId;

export type AdminRankTitleKey = `role.rank.${AdminRank}`;

/** The title key of a rank: "role.rank.warden". */
export const adminRankTitleKey = (rank: AdminRank): AdminRankTitleKey =>
	`role.rank.${rank}`;

/** The rank title keys, lowest rank first. */
export const ADMIN_RANK_TITLE_KEYS: readonly AdminRankTitleKey[] =
	ADMIN_RANKS.map(adminRankTitleKey);

/** The rank title items: the rank's name in the badge's colour. */
export const ADMIN_RANK_TITLE_DEFINITIONS: readonly TitleDefinitionInput[] =
	ADMIN_RANKS.map((rank) => ({
		color: ADMIN_RANK_COLORS[rank],
		key: adminRankTitleKey(rank),
		text: ADMIN_RANK_NAMES[rank],
	}));

/** `data_migrations` marker of the rank titles' one-time backfill. */
export const ADMIN_RANK_TITLE_BACKFILL_ID = "titles-admin-rank-backfill";

/**
 * The rank title of an admin XP total; null at 0 XP or less, where the
 * badge is hidden too.
 */
export function adminRankTitleKeyForXp(xp: number): AdminRankTitleKey | null {
	return xp > 0
		? adminRankTitleKey(adminRankForLevel(adminLevelForXp(xp)))
		: null;
}

/**
 * Each current staff member with admin XP, with their rank's title (profile
 * not checked). `only` limits it to some users.
 */
export async function adminRankHolders(
	only?: ObjectId[]
): Promise<(readonly [ObjectId, AdminRankTitleKey])[]> {
	const staff = await UserModel.find(
		{ role: staffRoleQuery(), ...(only ? { _id: { $in: only } } : {}) },
		{ _id: 1 }
	).lean<{ _id: ObjectId }[]>();
	const totals = await adminXpTotals(staff.map((user) => user._id));
	return staff.flatMap((user) => {
		const key = adminRankTitleKeyForXp(totals.get(String(user._id)) ?? 0);
		return key ? [[user._id, key] as const] : [];
	});
}
