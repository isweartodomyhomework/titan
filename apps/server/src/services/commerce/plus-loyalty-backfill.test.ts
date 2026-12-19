// The #879 backfill of Titan+ payments imported from the old site: months
// from the old site's feed post where there is one, an estimate from the
// amount where not, what the crest becomes, and that only imported rows still
// at 0 months are written, once.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	DonationModel,
	mongoose,
	PLUS_LIFETIME,
	PLUS_MONTH_MS,
	PostModel,
	ProfileModel,
	RoleGrantModel,
} from "@hype/db";

import { LEGACY_UNDATED_BEFORE, plusLoyalty } from "./plus-loyalty";
import {
	backfillLoyaltyMonths,
	estimateLegacyMonths,
	POST_MATCH_MS,
	planMonths,
	tierOf,
} from "./plus-loyalty-backfill";
import { makeUser, type Oid, profileOf, setupTestDb } from "./test-helpers";

setupTestDb("plus-loyalty-backfill");

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 13, 12);
const T = Date.UTC(2020, 5, 1, 10);
const oid = () => new mongoose.Types.ObjectId();
/** Months a lifetime member gets when counted from 22 Jan 2019. */
const SINCE_2019 = Math.floor(
	(NOW - LEGACY_UNDATED_BEFORE.getTime()) / PLUS_MONTH_MS
);

const row = (userId: Oid, amountCents: number, at: number | null) => ({
	_id: oid(),
	amountCents,
	date: at === null ? null : new Date(at),
	userId,
});

const post = (
	authorId: Oid,
	at: number,
	amountSgd: number,
	months: number
) => ({
	_id: oid(),
	authorId,
	createdAt: new Date(at),
	payload: { amountSgd, months },
});

describe("estimateLegacyMonths", () => {
	test("S$3.30 a month, at least 1, the yearly deal from 10 months", () => {
		expect(estimateLegacyMonths(330)).toBe(1);
		expect(estimateLegacyMonths(990)).toBe(3);
		expect(estimateLegacyMonths(2094)).toBe(6);
		expect(estimateLegacyMonths(60)).toBe(1);
		expect(estimateLegacyMonths(0)).toBe(1);
		expect(estimateLegacyMonths(3300)).toBe(12);
		expect(estimateLegacyMonths(6600)).toBe(24);
	});

	test("tiers follow the crest thresholds", () => {
		expect([0, 1, 3, 6, 12, 24, 36, 48, 60, 92].map(tierOf)).toEqual([
			"none",
			"steel",
			"bronze",
			"silver",
			"gold",
			"platinum",
			"ruby",
			"obsidian",
			"titan",
			"titan",
		]);
	});
});

describe("planMonths", () => {
	test("a post of the same player within 5 minutes gives the exact months", () => {
		const a = oid();
		const paid = row(a, 990, T);
		// 4 months for S$9.90: the first-time bonus the estimate cannot know.
		const plans = planMonths([paid], [post(a, T + 60_000, 9.9, 4)]);
		expect(plans).toEqual([
			{
				date: paid.date,
				months: 4,
				rowId: paid._id,
				source: "post",
				userId: a,
			},
		]);
	});

	test("no post, a late post or another player's post: the estimate", () => {
		const a = oid();
		const b = oid();
		const plans = planMonths(
			[row(a, 990, T), row(a, 3300, null)],
			[post(a, T + POST_MATCH_MS + 1, 9.9, 4), post(b, T, 9.9, 4)]
		);
		// Undated first, as the old site's rows are older.
		expect(plans.map((p) => [p.source, p.months, p.date])).toEqual([
			["estimate", 12, null],
			["estimate", 3, new Date(T)],
		]);
	});

	test("each post settles one payment, and the same amount wins over a closer post", () => {
		const a = oid();
		const big = row(a, 990, T);
		const small = row(a, 330, T + 20_000);
		const plans = planMonths(
			[small, big],
			[post(a, T + 10_000, 3.3, 1), post(a, T + 120_000, 9.9, 3)]
		);
		expect(plans.map((p) => [String(p.rowId), p.months])).toEqual([
			[String(big._id), 3],
			[String(small._id), 1],
		]);
		const one = planMonths(
			[row(a, 330, T), row(a, 330, T + 1000)],
			[post(a, T, 3.3, 2)]
		);
		expect(one.map((p) => p.source)).toEqual(["post", "estimate"]);
	});
});

beforeEach(async () => {
	await Promise.all([
		DonationModel.deleteMany({}),
		PostModel.collection.deleteMany({}),
		ProfileModel.deleteMany({}),
		RoleGrantModel.deleteMany({}),
	]);
});

/** An imported payment row as the legacy import wrote it (months 0). */
const legacyRow = (
	userId: Oid,
	legacyId: number,
	amountCents: number,
	date: Date | null,
	extra: Record<string, unknown> = {}
) =>
	DonationModel.collection.insertOne({
		amountCents,
		currency: "SGD",
		date,
		legacyId,
		months: 0,
		type: "plus",
		userId,
		...extra,
	});

const monthsOf = async (userId: Oid) => {
	const p = await profileOf(userId);
	return (await plusLoyalty(userId, p?.plusUntil ?? null, new Date(NOW)))
		.months;
};

describe("backfillLoyaltyMonths", () => {
	test("dry run reports, --write sets the months once, other rows are left alone", async () => {
		const past = await makeUser({}, { plusUntil: new Date(NOW - DAY) });
		const lifetime = await makeUser({}, { plusUntil: PLUS_LIFETIME });
		const other = await makeUser();
		const paidAt = new Date(T);
		await legacyRow(past, 200, 990, paidAt);
		await PostModel.collection.insertOne({
			authorId: past,
			createdAt: new Date(T + 30_000),
			deleted: false,
			kind: "plus_donation",
			legacyId: 50,
			payload: { amountSgd: 9.9, months: 3 },
		});
		await legacyRow(past, 10, 3300, null);
		await legacyRow(lifetime, 11, 330, null);
		// Not to be written: already has months, a staff grant, a Polar order.
		await legacyRow(other, 12, 660, null, { months: 2 });
		await legacyRow(other, 201, 990, paidAt, { grantedById: oid() });
		await legacyRow(other, 202, 990, paidAt, { paymentOrderId: oid() });

		const dry = await backfillLoyaltyMonths({ now: new Date(NOW) });
		expect(dry).toMatchObject({
			estimateCheck: { exact: 1, higher: 0, lower: 0 },
			estimated: 2,
			fromPost: 1,
			membersChanged: 1,
			membersChecked: 2,
			monthsAdded: 16,
			rows: 3,
			samples: [{ after: 15, before: 0, userId: String(past) }],
			tiers: {
				after: { gold: 1, titan: 1 },
				before: { none: 1, titan: 1 },
			},
			updated: 0,
		});
		expect(await DonationModel.countDocuments({ months: { $gt: 0 } })).toBe(1);
		// A lifetime member with only an undated payment counts from 2019.
		expect(await monthsOf(lifetime)).toBe(SINCE_2019);

		const run = await backfillLoyaltyMonths({
			now: new Date(NOW),
			write: true,
		});
		expect(run.updated).toBe(3);
		const months = async (legacyId: number) =>
			(await DonationModel.findOne({ legacyId }).lean())?.months;
		expect(await months(200)).toBe(3);
		expect(await months(10)).toBe(12);
		expect(await months(11)).toBe(1);
		expect(await months(12)).toBe(2);
		expect(await months(201)).toBe(0);
		expect(await months(202)).toBe(0);
		// What the Plus page shows now matches the dry run.
		expect(await monthsOf(past)).toBe(15);
		expect(await monthsOf(lifetime)).toBe(SINCE_2019);

		const again = await backfillLoyaltyMonths({
			now: new Date(NOW),
			write: true,
		});
		expect(again).toMatchObject({ membersChanged: 0, rows: 0, updated: 0 });
	});

	test("a lifetime member with no record counts from their role on this site", async () => {
		const u = await makeUser({}, { plusUntil: PLUS_LIFETIME });
		await RoleGrantModel.collection.insertOne({
			createdAt: new Date(NOW - 30 * PLUS_MONTH_MS - DAY),
			flags: "rt",
			steamId: String(u),
			userId: u,
		});
		const dry = await backfillLoyaltyMonths({ now: new Date(NOW) });
		expect(dry).toMatchObject({
			membersChanged: 0,
			membersChecked: 1,
			rows: 0,
			tiers: { after: { platinum: 1 }, before: { platinum: 1 } },
		});
		expect(await monthsOf(u)).toBe(30);
	});
});
