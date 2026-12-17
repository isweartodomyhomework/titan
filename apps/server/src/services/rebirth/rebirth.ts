// Rebirth (#675): read the status and confirm one. A confirm is one
// transaction: the profile's `rebirth`, the history row, the Legendary chests
// and the chat line land together or not at all. Lifetime XP, the wallet and
// the inventory are never lowered.
//
// Safe to repeat: the request names the rebirth count the player saw. Only one
// confirm can start from a count (conditional update, and the unique index of
// the history), and a repeat answers with that confirm's result.
import {
	REBIRTH_CHEST_TIER,
	REBIRTH_HISTORY_MAX,
	type RebirthRecord,
	type RebirthResult,
	type RebirthStatus,
	rebirthBoost,
	rebirthMark,
} from "@hype/contracts/rebirth";
import {
	mongoose,
	ProfileModel,
	type RebirthDoc,
	RebirthModel,
} from "@hype/db";

import { queueInGameBroadcast, rconSafe } from "../casino/common";
import { calculateLevel } from "../core/level";
import {
	SHOWN_LEVEL_FIELDS,
	type ShownLevelSource,
	shownLevel,
	shownXp,
} from "../core/shown-level";
import type { EventCtx } from "../game/core/registry";
import { runSiteAction } from "../game/core/site-ctx";
import { nextRebirth, planRebirth, rebirthBadges } from "./plan";

const toRecord = (row: RebirthDoc): RebirthRecord => ({
	at: row.at.toISOString(),
	boost: row.boost,
	chests: row.chests,
	from: row.from,
	levelAfter: row.levelAfter,
	levelBefore: row.levelBefore,
	spentXp: row.spentXp,
	to: row.to,
});

/** Everything the rebirth page shows about one player. */
export async function rebirthStatus(userId: string): Promise<RebirthStatus> {
	const [profile, rows] = await Promise.all([
		ProfileModel.findOne(
			{ userId },
			SHOWN_LEVEL_FIELDS
		).lean<ShownLevelSource>(),
		RebirthModel.find({ userId }).sort({ from: -1 }).lean<RebirthDoc[]>(),
	]);
	const count = profile?.rebirth?.count ?? 0;
	const xp = shownXp(profile);
	return {
		badges: rebirthBadges(rows),
		boost: rebirthBoost(count),
		count,
		history: rows.slice(0, REBIRTH_HISTORY_MAX).map(toRecord),
		level: shownLevel(profile).level,
		lifetimeLevel: calculateLevel(profile?.score ?? 0),
		lifetimeXp: profile?.score ?? 0,
		next: nextRebirth(count),
		plan: planRebirth(count, xp),
		xp,
	};
}

/** One chat line on every game server, queued in the confirm's transaction. */
const announce = (ctx: EventCtx, record: RebirthRecord) =>
	queueInGameBroadcast(
		{
			chat: `{titanpink}${rconSafe(ctx.profile?.name ?? "").slice(0, 64) || "Someone"} {titanwhite}has just been reborn as {titangreen2}${rebirthMark(record.to)}{titanwhite} and now earns {titanblue}${record.boost}x{titanwhite} career XP!`,
		},
		ctx.session
	);

/** The confirm itself, inside the transaction of `runSiteAction`. */
async function applyRebirth(
	ctx: EventCtx,
	from: number,
	rowId: mongoose.Types.ObjectId
): Promise<RebirthRecord> {
	const { profile, session, userId } = ctx;
	if (!(profile && userId)) {
		return ctx.reject("PROFILE_NOT_FOUND");
	}
	const count = profile.rebirth?.count ?? 0;
	if (count !== from) {
		const done = await RebirthModel.findOne({ from, userId }, null, {
			session,
		}).lean<RebirthDoc>();
		return done
			? toRecord(done)
			: ctx.reject(
					"REBIRTH_CHANGED",
					"Your rebirths changed since you opened this. Reload and try again."
				);
	}
	const { level } = shownLevel(profile);
	const plan = planRebirth(count, shownXp(profile));
	if (!plan) {
		return ctx.reject(
			"LEVEL_TOO_LOW",
			`Rebirth ${count + 1} needs level ${nextRebirth(count).level}. You are level ${level}.`
		);
	}
	const row: RebirthDoc = {
		at: ctx.occurredAt,
		boost: plan.boost,
		chests: plan.chests,
		from: count,
		levelAfter: plan.levelAfter,
		levelBefore: level,
		score: profile.score ?? 0,
		spentXp: plan.spentXp,
		steamId: profile.steamId,
		to: plan.to,
		userId,
	};
	const updated = await ProfileModel.updateOne(
		{
			_id: profile._id,
			"rebirth.count": count === 0 ? { $exists: false } : count,
		},
		{
			$set: {
				rebirth: {
					at: row.at,
					count: plan.to,
					spentXp: (profile.rebirth?.spentXp ?? 0) + plan.spentXp,
				},
			},
		},
		{ session }
	);
	if (updated.matchedCount !== 1) {
		return ctx.reject("REBIRTH_CHANGED", "Reload and try again.");
	}
	await RebirthModel.create([{ _id: rowId, ...row }], { session });
	await ctx.rewards.grant(
		userId,
		Array.from({ length: plan.chests }, () => ({
			kind: "chest" as const,
			tier: REBIRTH_CHEST_TIER,
		})),
		{ reason: "rebirth" }
	);
	const record = toRecord(row);
	await announce(ctx, record);
	return record;
}

/** `POST /api/me/rebirth`: every rebirth the player's XP pays for. */
export async function confirmRebirth(
	userId: string,
	from: number,
	now = new Date()
): Promise<RebirthResult> {
	const rowId = new mongoose.Types.ObjectId();
	const rebirth = await runSiteAction(
		{
			ledgerRef: { id: rowId, type: "Rebirth" },
			now,
			type: "site.rebirth",
			userId,
		},
		(ctx) => applyRebirth(ctx, from, rowId)
	);
	return { rebirth, status: await rebirthStatus(userId) };
}
