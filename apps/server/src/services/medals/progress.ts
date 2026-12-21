// The family medals' progress for the medal collection (titantf/titan#769):
// one read of the player's own records per family. Nothing is stored; the
// collection works out which medals that earns (medal-families.ts in
// apps/web). The level rules of #676 (contributor and donor levels) can
// replace the commit count and the donation total when they land.

import { CLASS_TIERS } from "@hype/contracts/contract-time";
import type { MedalProgress } from "@hype/contracts/medal-progress";
import {
	AccountModel,
	AdventClaimModel,
	ChallengeModel,
	DonationModel,
	FxRateModel,
	LegacyVeteranModel,
	mongoose,
	SecretSantaEntryModel,
	SecretSantaEventModel,
	SecretSantaParcelModel,
	TradeBotDonationModel,
	UserChallengeModel,
} from "@hype/db";

import { dayOf } from "../commerce/fx-rates";
import { rankClears } from "../game/challenges-contracts/ranks";

type Id = mongoose.Types.ObjectId;

/** The first advent calendar's year: claims start here. */
const FIRST_ADVENT_YEAR = 2025;
/** The first day Titan 2 recorded a join (Titan 1 players were there before). */
const TITAN2_FIRST_JOIN = new Date("2018-06-13T00:00:00.000Z");

async function commitsOf(userId: Id): Promise<number> {
	const row = await AccountModel.findOne(
		{ providerId: "github", userId },
		{ contributions: 1 }
	).lean<{ contributions?: { commits: number }[] }>();
	return (row?.contributions ?? []).reduce((s, r) => s + (r.commits || 0), 0);
}

/** Units of `currency` per USD on the stored day nearest `day`, or null. */
async function rateNear(currency: string, day: string): Promise<number | null> {
	const field = `perUsd.${currency}`;
	const has = { [field]: { $gt: 0 } };
	const row =
		(await FxRateModel.findOne({ day: { $lte: day }, ...has }, { [field]: 1 })
			.sort({ day: -1 })
			.lean<{ perUsd?: Record<string, number> }>()) ??
		(await FxRateModel.findOne({ day: { $gt: day }, ...has }, { [field]: 1 })
			.sort({ day: 1 })
			.lean<{ perUsd?: Record<string, number> }>());
	const rate = row?.perUsd?.[currency];
	return rate && rate > 0 ? rate : null;
}

async function donatedOf(userId: Id, steamId: string): Promise<number> {
	const [payments, items] = await Promise.all([
		DonationModel.find(
			{ userId },
			{ amountCents: 1, createdAt: 1, currency: 1, date: 1 }
		).lean<
			{
				amountCents?: number;
				createdAt?: Date;
				currency?: string;
				date?: Date | null;
			}[]
		>(),
		TradeBotDonationModel.aggregate<{ cents: number }>([
			{ $match: { state: "received", steamId } },
			{ $group: { _id: null, cents: { $sum: "$valueCents" } } },
		]),
	]);
	let total = items[0]?.cents ?? 0;
	const rates = new Map<string, Promise<number | null>>();
	const converted = payments.map(async (p) => {
		const cents = p.amountCents ?? 0;
		const code = (p.currency ?? "SGD").toUpperCase();
		if (cents <= 0 || code === "USD") {
			return cents;
		}
		// Legacy rows kept no date: their import day stands in.
		const day = dayOf(p.date ?? p.createdAt ?? new Date());
		const key = `${code}:${day}`;
		if (!rates.has(key)) {
			rates.set(key, rateNear(code, day));
		}
		const rate = await rates.get(key);
		return rate ? Math.round(cents / rate) : 0;
	});
	for (const cents of await Promise.all(converted)) {
		total += cents;
	}
	return Math.max(0, Math.round(total));
}

async function adventOf(
	userId: Id,
	now: Date
): Promise<MedalProgress["advent"]> {
	const rows = await AdventClaimModel.aggregate<{ _id: number; doors: number }>(
		[
			{
				$match: {
					day: { $gte: 1 },
					userId,
					year: { $gte: FIRST_ADVENT_YEAR, $lte: now.getUTCFullYear() },
				},
			},
			{ $group: { _id: "$year", doors: { $sum: 1 } } },
			{ $sort: { _id: 1 } },
		]
	);
	return rows.map((r) => ({ doors: r.doors, year: r._id }));
}

async function santaOf(userId: Id): Promise<MedalProgress["santa"]> {
	const events = await SecretSantaEventModel.find({}, { year: 1 })
		.sort({ year: 1 })
		.lean<{ _id: Id; year: number }[]>();
	const none = { gave: null, joined: null, opened: null };
	if (events.length === 0) {
		return none;
	}
	const ids = events.map((e) => e._id);
	const yearOf = new Map(events.map((e) => [String(e._id), e.year]));
	const [entries, gave, opened] = await Promise.all([
		SecretSantaEntryModel.find(
			{ eventId: { $in: ids }, state: { $ne: "returned" }, userId },
			{ eventId: 1 }
		).lean<{ eventId: Id }[]>(),
		SecretSantaParcelModel.find(
			{ eventId: { $in: ids }, santaId: userId, state: "opened" },
			{ eventId: 1 }
		).lean<{ eventId: Id }[]>(),
		SecretSantaParcelModel.find(
			{ eventId: { $in: ids }, recipientId: userId, state: "opened" },
			{ eventId: 1 }
		).lean<{ eventId: Id }[]>(),
	]);
	const first = (rows: { eventId: Id }[]) => {
		const years = rows
			.map((r) => yearOf.get(String(r.eventId)))
			.filter((y): y is number => typeof y === "number");
		return years.length ? Math.min(...years) : null;
	};
	return { gave: first(gave), joined: first(entries), opened: first(opened) };
}

/** Challenge sets where every challenge is done. */
async function setsOf(userId: Id): Promise<number> {
	const done = await UserChallengeModel.aggregate<{ _id: Id; n: number }>([
		{ $match: { status: "completed", userId } },
		{ $group: { _id: "$setId", n: { $sum: 1 } } },
	]);
	if (done.length === 0) {
		return 0;
	}
	const totals = await ChallengeModel.aggregate<{ _id: Id; n: number }>([
		{ $match: { setId: { $in: done.map((d) => d._id) } } },
		{ $group: { _id: "$setId", n: { $sum: 1 } } },
	]);
	const total = new Map(totals.map((t) => [String(t._id), t.n]));
	return done.filter((d) => {
		const of = total.get(String(d._id)) ?? 0;
		return of > 0 && d.n >= of;
	}).length;
}

async function memberSinceOf(
	createdAt: Date | null,
	steamId: string
): Promise<string | null> {
	const legacy = await LegacyVeteranModel.findOne(
		{ steamId },
		{ joinedAt: 1 }
	).lean<{ joinedAt?: Date | null }>();
	// Titan 1 players have no date; they were there before Titan 2's first.
	const veteran = legacy ? (legacy.joinedAt ?? TITAN2_FIRST_JOIN) : null;
	const dates = [createdAt, veteran].filter(
		(d): d is Date => d instanceof Date
	);
	if (dates.length === 0) {
		return null;
	}
	return new Date(Math.min(...dates.map((d) => d.getTime()))).toISOString();
}

/** The signed-in player's progress toward every family medal. */
export async function medalProgress(viewer: {
	createdAt: Date | null;
	steamId: string;
	userId: string;
}): Promise<MedalProgress> {
	const userId = new mongoose.Types.ObjectId(viewer.userId);
	const now = new Date();
	const [
		commits,
		donatedCents,
		advent,
		santa,
		challengeSets,
		clears,
		memberSince,
	] = await Promise.all([
		commitsOf(userId),
		donatedOf(userId, viewer.steamId),
		adventOf(userId, now),
		santaOf(userId),
		setsOf(userId),
		rankClears(userId),
		memberSinceOf(viewer.createdAt, viewer.steamId),
	]);
	return {
		advent,
		challengeSets,
		commits,
		contractRanks: CLASS_TIERS.filter((tier) => (clears[tier] ?? 0) > 0),
		donatedCents,
		memberSince,
		santa,
	};
}
