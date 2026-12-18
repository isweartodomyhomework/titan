// One-off for #646: item submissions accepted in the workshop before the
// accept listed them in the shop (./submission `acceptWorkshopSubmission`).
// Each accepted item submission with no store item made from it is listed
// the way an accept lists it now (`listingOf`), recorded on the item's
// history with the submission. Safe to run again: a listed submission is
// skipped, and the unique index on item_changes.submissionId refuses a
// second item. A store item with the same name, made by hand, is left to
// staff (counted, never touched). Counts only unless `apply`.
import type { StaffItemValues } from "@hype/contracts/staff-item-registry";
import {
	StoreItemChangeModel,
	StoreItemModel,
	WorkshopSubmissionModel,
} from "@hype/db";

import type { ItemActor } from "./audit";
import { createStaffItem } from "./mutations";
import { listingOf, WORKSHOP_LISTING_REASON } from "./submission";

export interface WorkshopBackfillCounts {
	/** Accepted item submissions (not deleted). */
	accepted: number;
	/** A store item was already made from the submission. */
	alreadyListed: number;
	/** Not sellable as it is (no price, no store type, no function). */
	cannotList: number;
	/** Listed by this run (apply only). */
	listed: number;
	/** A store item of the same name exists, not linked: left to staff. */
	sameName: number;
	/** Would be listed by an apply run. */
	toList: number;
}

type SubmissionDoc = Parameters<typeof listingOf>[0];

export async function backfillWorkshopListings({
	actor,
	apply,
}: {
	/** The staff member the history rows name (apply only). */
	actor?: ItemActor;
	apply: boolean;
}): Promise<WorkshopBackfillCounts> {
	if (apply && !actor) {
		throw new Error("backfillWorkshopListings: apply needs an actor");
	}
	const docs = await WorkshopSubmissionModel.find({
		deleted: { $ne: true },
		result: "accepted",
		type: "Item",
	})
		.sort({ createdAt: 1 })
		.lean<SubmissionDoc[]>();
	const linkRows = await StoreItemChangeModel.find(
		{ submissionId: { $in: docs.map((doc) => doc._id) } },
		{ submissionId: 1 }
	).lean();
	const linked = new Set(linkRows.map((row) => String(row.submissionId)));
	const open = docs.filter((doc) => !linked.has(String(doc._id)));
	const listings = open.flatMap((doc) => {
		const values = listingOf(doc);
		return values ? [{ id: String(doc._id), values }] : [];
	});
	const named = await StoreItemModel.find(
		{ name: { $in: listings.map((listing) => listing.values.name) } },
		{ name: 1 }
	).lean<{ name: string }[]>();
	const taken = new Set(named.map((item) => item.name));
	const toList = listings.filter((listing) => !taken.has(listing.values.name));
	const counts: WorkshopBackfillCounts = {
		accepted: docs.length,
		alreadyListed: docs.length - open.length,
		cannotList: open.length - listings.length,
		listed: 0,
		sameName: listings.length - toList.length,
		toList: toList.length,
	};
	if (apply && actor) {
		counts.listed = await listInTurn({ ...actor, isRoot: true }, toList);
	}
	return counts;
}

/** One item, one transaction, one after the other. */
async function listInTurn(
	actor: ItemActor,
	listings: { id: string; values: StaffItemValues }[]
): Promise<number> {
	let listed = 0;
	for (const { id, values } of listings) {
		// biome-ignore lint/performance/noAwaitInLoops: one small transaction per item, in order
		await createStaffItem(
			actor,
			{ ...values, reason: WORKSHOP_LISTING_REASON },
			{ submissionId: id }
		);
		listed += 1;
	}
	return listed;
}
