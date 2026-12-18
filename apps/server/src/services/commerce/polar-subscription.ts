// Polar subscription webhooks → PlusSubscription state (called from ./polar
// once the event is known to be a Titan+ subscription of a known user).
//
// Polar can deliver subscription events late, twice or out of order, so the
// row only moves forward:
//   - a revocation is final: later active / canceled events change nothing;
//   - an event about an older version of the subscription (Polar's
//     `modifiedAt`, falling back to `createdAt`) than the one stored is
//     ignored, so a late "active" cannot undo a newer cancellation.
// A revocation takes back the unused part of the period exactly once. The
// read and the write share one transaction: two events for one subscription
// conflict on the row and the loser retries against the winner's state.
import type {
	PolarSubscription,
	SubscriptionEvent,
} from "@hype/auth/lib/polar-hooks";
import { PlusSubscriptionModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logEvent } from "../../lib/request-log";
import { shortenPlus } from "./plus";

interface StoredSubscription {
	polarModifiedAt?: Date | null;
	revokedAt?: Date | null;
}

/** When Polar last changed `sub`, by Polar's clock; null when unknown. */
export function polarModifiedAtOf(sub: PolarSubscription): Date | null {
	const raw = sub.modifiedAt ?? sub.createdAt;
	if (!raw) {
		return null;
	}
	const at = new Date(raw);
	return Number.isNaN(at.getTime()) ? null : at;
}

/** Why `event` must not change `row`, or null when it applies. */
function ignoredBecause(
	row: StoredSubscription | null,
	event: SubscriptionEvent,
	at: Date | null
): string | null {
	if (row?.revokedAt) {
		return event === "revoked" ? "already revoked" : "revoked is final";
	}
	if (
		event !== "revoked" &&
		at &&
		row?.polarModifiedAt &&
		at.getTime() < row.polarModifiedAt.getTime()
	) {
		return "older than the stored state";
	}
	return null;
}

/** Apply one subscription event for `userId` (see the file comment). */
export async function applySubscriptionEvent(
	sub: PolarSubscription,
	event: SubscriptionEvent,
	userId: string
): Promise<void> {
	const at = polarModifiedAtOf(sub);
	await withTransaction(async (session) => {
		const row = await PlusSubscriptionModel.findOne(
			{ polarSubscriptionId: sub.id },
			{ polarModifiedAt: 1, revokedAt: 1 },
			{ session }
		).lean<StoredSubscription>();
		const ignored = ignoredBecause(row, event, at);
		if (ignored) {
			logEvent("info", {
				action: "polar.subscription_event_ignored",
				polar: { event, id: sub.id },
				reason: ignored,
			});
			return;
		}
		await PlusSubscriptionModel.updateOne(
			{ polarSubscriptionId: sub.id },
			{
				$set: {
					cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
					currentPeriodEnd: sub.currentPeriodEnd,
					status: event === "revoked" ? "revoked" : sub.status,
					userId,
					...(at ? { polarModifiedAt: at } : {}),
					...(event === "revoked" ? { revokedAt: new Date() } : {}),
				},
			},
			{ session, upsert: true }
		);
		// Revocation ends access now: take back the unused part of the period.
		// `row.revokedAt` was unset (checked above), so this runs once.
		if (event === "revoked") {
			const remaining = sub.currentPeriodEnd.getTime() - Date.now();
			if (remaining > 0) {
				await shortenPlus(userId, remaining, session);
			}
		}
	});
}
