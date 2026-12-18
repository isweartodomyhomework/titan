// Polar subscription webhooks → PlusSubscription state; a revocation takes
// back the unused part of the period exactly once (redeliveries and later
// active/canceled events grant nothing back), and a late, older event never
// moves the row backwards.
import { describe, expect, test } from "bun:test";

import type {
	PolarSubscription,
	SubscriptionEvent,
} from "@hype/auth/lib/polar-hooks";
import { mongoose, PlusSubscriptionModel } from "@hype/db";

import { handleSubscription } from "./polar";
import { makeUser, type Oid, profileOf, setupTestDb } from "./test-helpers";

setupTestDb("polar_subscription");

const IDS = {
	exchange: "prod_ex",
	expPack: "prod_exp",
	giftcard: "prod_gc",
	titanPlus: "prod_plus",
};
const DAY = 24 * 3600 * 1000;
/** Tolerance for "now" moving between the call and the assertion. */
const SLACK = 60_000;

function subscription(
	userId: Oid | null,
	fields: Record<string, unknown> = {}
): PolarSubscription {
	return {
		cancelAtPeriodEnd: false,
		currentPeriodEnd: new Date(Date.now() + 10 * DAY),
		customer: { externalId: userId ? String(userId) : null },
		id: `sub_${new mongoose.Types.ObjectId().toHexString()}`,
		productId: IDS.titanPlus,
		status: "active",
		...fields,
	} as unknown as PolarSubscription;
}

/** A user whose Titan+ runs `days` from now. */
const plusUser = (days: number) =>
	makeUser({}, { plusUntil: new Date(Date.now() + days * DAY) });

const plusUntilMs = async (userId: Oid) =>
	(await profileOf(userId))?.plusUntil?.getTime() ?? 0;

const rowOf = (id: string) =>
	PlusSubscriptionModel.findOne({ polarSubscriptionId: id }).lean();

/** `sub` as Polar sends it after a change at `modifiedAt`. */
const at = (
	sub: PolarSubscription,
	modifiedAt: Date,
	fields: Record<string, unknown> = {}
) => ({ ...sub, modifiedAt, ...fields }) as unknown as PolarSubscription;

describe("handleSubscription", () => {
	test("active → upserted subscription row, no Plus change", async () => {
		const userId = await plusUser(30);
		const before = await plusUntilMs(userId);
		const sub = subscription(userId);
		await handleSubscription(sub, "active", IDS);
		const row = await PlusSubscriptionModel.findOne({
			polarSubscriptionId: sub.id,
		}).lean();
		expect(row?.status).toBe("active");
		expect(String(row?.userId)).toBe(String(userId));
		expect(row?.revokedAt ?? null).toBeNull();
		expect(await plusUntilMs(userId)).toBe(before);
	});

	test("revoked shortens plusUntil by the remaining period — once, even when redelivered", async () => {
		const userId = await plusUser(30);
		const before = await plusUntilMs(userId);
		const sub = subscription(userId);
		await handleSubscription(sub, "active", IDS);
		await handleSubscription(sub, "revoked", IDS);
		const after = await plusUntilMs(userId);
		expect(Math.abs(before - after - 10 * DAY)).toBeLessThan(SLACK);
		const row = await PlusSubscriptionModel.findOne({
			polarSubscriptionId: sub.id,
		}).lean();
		expect(row?.status).toBe("revoked");
		expect(row?.revokedAt).toBeInstanceOf(Date);

		await handleSubscription(sub, "revoked", IDS);
		await Promise.all([
			handleSubscription(sub, "revoked", IDS),
			handleSubscription(sub, "revoked", IDS),
		]);
		expect(await plusUntilMs(userId)).toBe(after);
	});

	test("active/canceled after a revocation keep revokedAt and grant no time back", async () => {
		const userId = await plusUser(30);
		const sub = subscription(userId);
		await handleSubscription(sub, "revoked", IDS);
		const revoked = await PlusSubscriptionModel.findOne({
			polarSubscriptionId: sub.id,
		}).lean();
		const after = await plusUntilMs(userId);
		await handleSubscription(sub, "canceled", IDS);
		await handleSubscription(sub, "active", IDS);
		const row = await PlusSubscriptionModel.findOne({
			polarSubscriptionId: sub.id,
		}).lean();
		expect(row?.revokedAt?.getTime()).toBe(revoked?.revokedAt?.getTime());
		expect(row?.status).toBe("revoked");
		expect(await plusUntilMs(userId)).toBe(after);
		// A redelivered revocation after that still takes nothing more.
		await handleSubscription(sub, "revoked", IDS);
		expect(await plusUntilMs(userId)).toBe(after);
	});

	test("a late, older event does not undo a newer one", async () => {
		const userId = await plusUser(30);
		const sub = subscription(userId);
		const t0 = new Date(Date.now() - 2 * DAY);
		const t1 = new Date(Date.now() - DAY);
		await handleSubscription(
			at(sub, t1, { cancelAtPeriodEnd: true }),
			"canceled",
			IDS
		);
		await handleSubscription(at(sub, t0), "active", IDS);
		const row = await rowOf(sub.id);
		expect(row?.cancelAtPeriodEnd).toBe(true);
		expect(row?.polarModifiedAt?.getTime()).toBe(t1.getTime());
		// A newer event (the player resumed the subscription) applies.
		await handleSubscription(at(sub, new Date()), "active", IDS);
		expect((await rowOf(sub.id))?.cancelAtPeriodEnd).toBe(false);
	});

	test("10 events at once around a revocation: revoked for good, time taken once", async () => {
		const userId = await plusUser(30);
		const before = await plusUntilMs(userId);
		const sub = subscription(userId);
		const events: SubscriptionEvent[] = [
			"active",
			"canceled",
			"revoked",
			"active",
			"revoked",
			"canceled",
			"active",
			"revoked",
			"active",
			"canceled",
		];
		await Promise.allSettled(
			events.map((event) => handleSubscription(sub, event, IDS))
		);
		// Polar redelivers whatever failed (a lost race on the first insert).
		for (const event of events) {
			// biome-ignore lint/performance/noAwaitInLoops: redeliveries one by one, like Polar
			await handleSubscription(sub, event, IDS);
		}
		expect((await rowOf(sub.id))?.status).toBe("revoked");
		const after = await plusUntilMs(userId);
		expect(Math.abs(before - after - 10 * DAY)).toBeLessThan(SLACK);
	});

	test("a period that already ended shortens nothing", async () => {
		const userId = await plusUser(30);
		const before = await plusUntilMs(userId);
		await handleSubscription(
			subscription(userId, { currentPeriodEnd: new Date(Date.now() - DAY) }),
			"revoked",
			IDS
		);
		expect(await plusUntilMs(userId)).toBe(before);
	});

	test("never shortens below now", async () => {
		const userId = await plusUser(2);
		await handleSubscription(subscription(userId), "revoked", IDS);
		const after = await plusUntilMs(userId);
		expect(after).toBeLessThanOrEqual(Date.now());
		expect(after).toBeGreaterThan(Date.now() - SLACK);
	});

	test("another product or no user id is a no-op", async () => {
		const userId = await plusUser(30);
		const before = await plusUntilMs(userId);
		const other = subscription(userId, { productId: IDS.giftcard });
		await handleSubscription(other, "revoked", IDS);
		const anonymous = subscription(null);
		await handleSubscription(anonymous, "revoked", IDS);
		const invalid = subscription(null, {
			customer: { externalId: "not-an-object-id" },
		});
		await handleSubscription(invalid, "revoked", IDS);
		expect(await plusUntilMs(userId)).toBe(before);
		expect(
			await PlusSubscriptionModel.countDocuments({
				polarSubscriptionId: { $in: [other.id, anonymous.id, invalid.id] },
			})
		).toBe(0);
	});
});
