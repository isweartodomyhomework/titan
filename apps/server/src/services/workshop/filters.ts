// Workshop lookup filters (item / map / mission types; legacy workshop_filter).
// Item types are the shop's own categories (#1344): the one shared list the
// site shop and the game's Browse Shop read, so every live category can be
// submitted and a new one shows up here on its own. Map and mission types
// are staff-made rows.
import { WORKSHOP_ITEM_CATEGORIES } from "@hype/contracts/workshop-destinations";
import {
	WORKSHOP_FILTER_TYPES,
	WorkshopFilterModel,
	type WorkshopFilterType,
} from "@hype/db";

import {
	duplicateError,
	isDuplicateKey,
	notFoundError,
	toObjectId,
} from "./common";

/** Map and mission types used when the workshop_filter collection has none. */
const DEFAULT_FILTERS: Record<WorkshopFilterType, string[]> = {
	item: [],
	map: [],
	mission: [],
};

/** GET /filters — sidebar + form selects (legacy workshop_filter). */
export async function listFilters() {
	const rows = await WorkshopFilterModel.find({}).sort({ name: 1 }).lean();
	const out = {} as Record<
		WorkshopFilterType,
		{ id: string | null; name: string }[]
	>;
	for (const type of WORKSHOP_FILTER_TYPES) {
		const typed = rows.filter((r) => r.type === type);
		if (type === "item") {
			out.item = WORKSHOP_ITEM_CATEGORIES.map((name) => ({ id: null, name }));
			continue;
		}
		out[type] =
			typed.length > 0
				? typed.map((r) => ({ id: String(r._id), name: r.name }))
				: DEFAULT_FILTERS[type].map((name) => ({ id: null, name }));
	}
	return out;
}

export async function addFilter(type: WorkshopFilterType, name: string) {
	try {
		const doc = await WorkshopFilterModel.create({ name: name.trim(), type });
		return { id: String(doc._id) };
	} catch (error) {
		if (isDuplicateKey(error)) {
			throw duplicateError("Filter already exists", error);
		}
		throw error;
	}
}

export async function removeFilter(id: string) {
	const res = await WorkshopFilterModel.deleteOne({ _id: toObjectId(id) });
	if (res.deletedCount === 0) {
		throw notFoundError("Filter");
	}
	return { ok: true };
}
