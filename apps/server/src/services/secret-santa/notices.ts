// One-off messages at stage boundaries. Each is claimed on the event
// (`notices.<key>`) in the same transaction as what it sends, so a job that
// runs twice, or late, sends it once or not at all.
//
//   announce  joining opened: one post in the activity feed
//   open      opening day: a notification to everyone with a gift waiting
import {
	PostModel,
	SecretSantaEventModel,
	SecretSantaParcelModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { publishSystemPost } from "../social/system-posts";
import {
	type EventDoc,
	type ParcelDoc,
	type Session,
	santaNotify,
} from "./common";

export type NoticeKey = "announce" | "open";

/**
 * Run `send` once. `from`..`until` is the window in which it still makes
 * sense; a run after `until` only marks it as handled.
 */
async function sendOnce(
	event: EventDoc,
	key: NoticeKey,
	now: Date,
	window: { from: Date; until: Date },
	send: (session: Session) => Promise<number>
): Promise<number> {
	if (
		event.status !== "active" ||
		event.notices?.[key] ||
		now.getTime() < window.from.getTime()
	) {
		return 0;
	}
	return await withTransaction(async (session) => {
		const claimed = await SecretSantaEventModel.updateOne(
			{
				_id: event._id,
				[`notices.${key}`]: { $exists: false },
				status: "active",
			},
			{ $set: { [`notices.${key}`]: now } },
			{ session }
		);
		if (
			claimed.modifiedCount !== 1 ||
			now.getTime() >= window.until.getTime()
		) {
			return 0;
		}
		return await send(session);
	});
}

/** Joining opened: one post in the activity feed, once per year. */
export const announceEvent = (event: EventDoc, now: Date) =>
	sendOnce(
		event,
		"announce",
		now,
		{ from: event.signupOpensAt, until: event.signupClosesAt },
		async (session) => {
			const refId = String(event.year);
			const posted = await PostModel.exists({
				kind: "secret_santa",
				refId,
			}).session(session);
			if (posted) {
				return 0;
			}
			await publishSystemPost(
				"secret_santa",
				{ year: event.year },
				{ refId, refType: "SecretSantaEvent", session }
			);
			return 1;
		}
	);

/** Opening day: everyone with a gift waiting. */
export const noticeOpen = (event: EventDoc, now: Date) =>
	event.finalizedAt
		? sendOnce(
				event,
				"open",
				now,
				{ from: event.opensAt, until: event.deliverAt },
				async (session) => {
					const parcels = await SecretSantaParcelModel.find(
						{
							eventId: event._id,
							recipientId: { $ne: null },
							state: "wrapped",
						},
						{ recipientId: 1 },
						{ session }
					).lean<Pick<ParcelDoc, "recipientId">[]>();
					const notices = parcels.flatMap((p) =>
						p.recipientId
							? [
									{
										message:
											"Your gift is ready to open. Untie it on the Secret Santa page to see what is inside and who sent it.",
										recipientId: p.recipientId,
										title: "Secret Santa: your gift is ready to open",
										type: "santa.ready",
									},
								]
							: []
					);
					await santaNotify(notices, session);
					return notices.length;
				}
			)
		: Promise.resolve(0);
