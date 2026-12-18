// One step for events made under the old rules (sign up, confirm, at least
// three players, a matching day). An event of the running year that the old
// match cancelled for too few players, or that never got to matching, is put
// back on the new schedule and reopened: under the old rules nothing left an
// inventory before matching, so there is nothing to refund. Old sign-ups are
// cleared (joining is now putting a gift in) and those players are told the
// event is open again. Runs from the yearly job; an event already on the new
// rules has no `confirmClosesAt` and is never touched.
import { defaultSantaSchedule } from "@hype/contracts/secret-santa";
import {
	SecretSantaEntryModel,
	SecretSantaEventModel,
	SecretSantaParcelModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import type { ObjectId } from "./common";
import { santaNotify } from "./common";
import { returnParcel } from "./parcels";

interface LegacyEvent {
	_id: ObjectId;
	cancelledById?: unknown;
	cancelReason?: string | null;
	matchedAt?: Date | null;
	status: string;
	year: number;
}

export interface ReviveResult {
	/** Old sign-ups cleared (and told the event is open again). */
	cleared: number;
	/** Gifts that were wrapped and went back (none expected). */
	returned: number;
	year: number;
}

/** True for an event the old rules stopped, not a person. */
const revivable = (event: LegacyEvent): boolean =>
	event.status === "cancelled"
		? !event.cancelledById &&
			(event.cancelReason ?? "").startsWith("Fewer than")
		: !event.matchedAt;

/** Reopen this year's old-rules event. Null when there is nothing to do. */
export function reviveLegacyEvent(now: Date): Promise<ReviveResult | null> {
	const year = now.getUTCFullYear();
	const schedule = defaultSantaSchedule(year);
	if (now.getTime() >= Date.parse(schedule.signupClosesAt)) {
		return Promise.resolve(null);
	}
	return withTransaction(async (session) => {
		const raw = SecretSantaEventModel.collection;
		const event = (await raw.findOne(
			{ confirmClosesAt: { $exists: true }, year },
			{ session }
		)) as LegacyEvent | null;
		if (!(event && revivable(event))) {
			return null;
		}
		// The raw collection: the model no longer knows the old fields.
		const updated = await raw.updateOne(
			{ _id: event._id, confirmClosesAt: { $exists: true } },
			{
				$set: {
					deliverAt: new Date(schedule.deliverAt),
					opensAt: new Date(schedule.opensAt),
					signupClosesAt: new Date(schedule.signupClosesAt),
					signupOpensAt: new Date(schedule.signupOpensAt),
					status: "active",
					updatedAt: now,
				},
				$unset: {
					cancelledAt: "",
					cancelReason: "",
					confirmClosesAt: "",
					deliveredAt: "",
					finalAt: "",
					finalizedAt: "",
					giftDeadlineAt: "",
					matchedAt: "",
					notices: "",
					relinkedAt: "",
					seed: "",
				},
			},
			{ session }
		);
		if (updated.modifiedCount !== 1) {
			return null;
		}
		const wrapped = await SecretSantaParcelModel.find(
			{ eventId: event._id, live: true, state: "wrapped" },
			{ _id: 1 },
			{ session }
		).lean<{ _id: ObjectId }[]>();
		let returned = 0;
		for (const { _id } of wrapped) {
			// biome-ignore lint/performance/noAwaitInLoops: one session, operations must not overlap
			returned += (await returnParcel(_id, "cancelled", now, session)) ? 1 : 0;
		}
		const entries = await SecretSantaEntryModel.collection
			.find({ eventId: event._id }, { projection: { userId: 1 }, session })
			.toArray();
		await SecretSantaEntryModel.collection.deleteMany(
			{ eventId: event._id },
			{ session }
		);
		await santaNotify(
			entries.map((e) => ({
				message: `Secret Santa ${year} is open again. There is no sign-up or confirmation any more: put a gift in before ${new Date(schedule.signupClosesAt).getUTCDate()} Dec, 23:00 UTC to join, and you are matched with another player.`,
				recipientId: e.userId as ObjectId,
				title: `Secret Santa ${year} is open again`,
				type: "santa.reopened",
			})),
			session
		);
		return { cleared: entries.length, returned, year };
	});
}
