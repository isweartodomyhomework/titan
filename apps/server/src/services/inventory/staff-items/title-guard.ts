// Titles the site hands out (#945): a store item with a `titleKey` belongs to
// services/titles/grants.ts, which gives it to the holders of a role, a
// subscription or a result and takes it back. Staff may change its name,
// colour, picture and quality; they may not retire it (holders would keep a
// title nobody can be given any more) or make it sellable, tradable or
// another type.
import {
	STAFF_ITEM_FIELD_BY_KEY,
	type StaffItemFieldChange,
	type StaffItemFieldKey,
} from "@hype/contracts/staff-item-registry";

import { StaffItemError } from "./rules";

/** Fields of a managed title that stay as the site set them. */
export const MANAGED_TITLE_FIELDS: readonly StaffItemFieldKey[] = [
	"isGiftable",
	"isMarketable",
	"isTradable",
	"price",
	"type",
];

/** Why a bulk action leaves a managed title alone. */
export const MANAGED_TITLE_SKIP = "a title the site hands out";

/** Whether the item is a title the site hands out. */
export const isManagedTitle = (item: { titleKey?: string | null }): boolean =>
	typeof item.titleKey === "string" && item.titleKey !== "";

/** Retiring a managed title is refused. */
export function assertNotManagedTitle(item: {
	titleKey?: string | null;
}): void {
	if (isManagedTitle(item)) {
		throw new StaffItemError(
			409,
			"ITEM_TITLE_MANAGED",
			"This title is handed out by the site. It cannot be retired."
		);
	}
}

/** An edit of a managed title may not touch MANAGED_TITLE_FIELDS. */
export function assertManagedTitleEdit(
	item: { titleKey?: string | null },
	changes: readonly StaffItemFieldChange[]
): void {
	if (!isManagedTitle(item)) {
		return;
	}
	const locked = changes.find((change) =>
		MANAGED_TITLE_FIELDS.includes(change.field)
	);
	if (locked) {
		throw new StaffItemError(
			409,
			"ITEM_TITLE_MANAGED",
			`This title is handed out by the site. ${STAFF_ITEM_FIELD_BY_KEY[locked.field].label} cannot change.`
		);
	}
}
