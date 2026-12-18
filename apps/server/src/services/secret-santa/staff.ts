// Staff tools of the event page: numbers, the schedule editor and the
// minimum (root), cancel (root). The event itself is created by a job.
// Every change writes its own staff log row inside the same transaction.
import type { SantaScheduleKey } from "@hype/contracts/secret-santa";
import type {
	SantaNumbers,
	SantaStaffOverview,
} from "@hype/contracts/secret-santa-staff";
import {
	SecretSantaEntryModel,
	SecretSantaEventModel,
	SecretSantaParcelModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { cancelEvent } from "./cancel";
import {
	type EventDoc,
	type ObjectId,
	SANTA_MIN_ITEM_VALUE_CAP,
	SantaError,
} from "./common";
import {
	currentEvent,
	describeChanges,
	editableKeys,
	planScheduleEdit,
} from "./schedule";
import { eventView } from "./views";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

async function numbersOf(eventId: ObjectId): Promise<SantaNumbers> {
	const [entries, parcels] = await Promise.all([
		SecretSantaEntryModel.aggregate<{ _id: string; n: number }>([
			{ $match: { eventId } },
			{ $group: { _id: "$state", n: { $sum: 1 } } },
		]),
		SecretSantaParcelModel.aggregate<{ _id: string; n: number }>([
			{ $match: { eventId } },
			{ $group: { _id: "$state", n: { $sum: 1 } } },
		]),
	]);
	const entry = new Map(entries.map((r) => [r._id, r.n]));
	const parcel = new Map(parcels.map((r) => [r._id, r.n]));
	const of = (map: Map<string, number>, ...keys: string[]) =>
		keys.reduce((sum, key) => sum + (map.get(key) ?? 0), 0);
	return {
		matched: of(entry, "matched"),
		opened: of(parcel, "opened"),
		returned: of(entry, "returned"),
		waiting: of(entry, "waiting"),
		wrapped: of(parcel, "wrapped"),
	};
}

export async function staffOverview(now: Date): Promise<SantaStaffOverview> {
	const event = await currentEvent(now);
	if (!event) {
		return { editable: [], event: null, numbers: null };
	}
	const [view, numbers] = await Promise.all([
		eventView(event, now),
		numbersOf(event._id),
	]);
	return {
		editable: editableKeys(event, now),
		event: view,
		numbers,
	};
}

async function eventForEdit(now: Date): Promise<EventDoc> {
	const event = await currentEvent(now);
	if (!event) {
		throw new SantaError(404, "NO_EVENT", "There is no event to edit.");
	}
	return event;
}

/** Root edits stage times that have not passed; the order must hold. */
export async function staffEditSchedule(
	actor: StaffActor,
	patch: Partial<Record<SantaScheduleKey, Date>>,
	reason: string,
	now: Date
): Promise<void> {
	const event = await eventForEdit(now);
	const { changes, next } = planScheduleEdit(event, patch, now);
	if (changes.length === 0) {
		return;
	}
	await withTransaction(async (session) => {
		// Only if nobody changed the schedule in between (compare every old value).
		const guard = Object.fromEntries(changes.map((c) => [c.key, c.from]));
		const updated = await SecretSantaEventModel.updateOne(
			{ _id: event._id, status: "active", ...guard },
			{ $set: next },
			{ session }
		);
		if (updated.modifiedCount !== 1) {
			throw new SantaError(
				409,
				"SCHEDULE_CHANGED",
				"The schedule changed while you were editing. Reload and try again."
			);
		}
		await logStaffAction(
			actor,
			`changed the Secret Santa ${event.year} schedule: ${describeChanges(changes)} (${reason})`,
			{ session }
		);
	});
}

/**
 * Root changes the per-item minimum, until joining closes. Gifts already in
 * keep the items they hold.
 */
export async function staffSetMinimum(
	actor: StaffActor,
	cents: number,
	reason: string,
	now: Date
): Promise<void> {
	if (
		!Number.isSafeInteger(cents) ||
		cents < 0 ||
		cents > SANTA_MIN_ITEM_VALUE_CAP
	) {
		throw new SantaError(400, "INVALID_AMOUNT", "Enter a valid minimum.");
	}
	const event = await eventForEdit(now);
	if (
		event.status === "cancelled" ||
		now.getTime() >= event.signupClosesAt.getTime()
	) {
		throw new SantaError(
			409,
			"GIFT_CLOSED",
			"Joining is closed. The minimum can no longer change."
		);
	}
	await withTransaction(async (session) => {
		const updated = await SecretSantaEventModel.updateOne(
			{
				_id: event._id,
				minItemValueCents: event.minItemValueCents,
				status: "active",
			},
			{ $set: { minItemValueCents: cents } },
			{ session }
		);
		if (updated.matchedCount !== 1) {
			throw new SantaError(
				409,
				"SCHEDULE_CHANGED",
				"The minimum changed while you were editing. Reload and try again."
			);
		}
		await logStaffAction(
			actor,
			`changed the Secret Santa ${event.year} item minimum: ${dollars(event.minItemValueCents)} → ${dollars(cents)} (${reason})`,
			{ session }
		);
	});
}

/** Root cancels the event: every wrapped parcel goes back to its giver. */
export async function staffCancel(
	actor: StaffActor,
	reason: string,
	now: Date
): Promise<{ returned: number }> {
	const event = await eventForEdit(now);
	if (event.status === "cancelled") {
		throw new SantaError(409, "EVENT_CANCELLED", "This event was cancelled.");
	}
	const { cancelled, returned } = await cancelEvent(event._id, reason, now, {
		beforeCommit: async (session) => {
			await logStaffAction(
				actor,
				`cancelled Secret Santa ${event.year}; every wrapped gift returns to its giver (${reason})`,
				{ session }
			);
		},
		cancelledById: String(actor.id),
	});
	if (!cancelled) {
		throw new SantaError(
			409,
			"TOO_LATE",
			"Parcels can already be opened, so the event can no longer be cancelled."
		);
	}
	return { returned };
}
