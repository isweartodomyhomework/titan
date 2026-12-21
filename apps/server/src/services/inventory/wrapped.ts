// Gift Wrap (#1351): a wrapped copy is a present. It can be traded, sent and
// unwrapped, but nothing else: it cannot be equipped, listed or sold on the
// Marketplace, sold to the shop, deleted, crafted or used until the owner
// unwraps it. This is the one guard every one of those paths calls; the
// conditional writes also carry `NOT_WRAPPED` so a copy wrapped meanwhile
// loses the race.
import { InventoryItemModel, type mongoose } from "@hype/db";

import { InventoryError } from "./errors";

type Id = string | mongoose.Types.ObjectId;

/** Error code of every refusal of a wrapped copy. */
export const ITEM_WRAPPED = "ITEM_WRAPPED";

/** Filter part: only copies that are not wrapped (null matches absent too). */
export const NOT_WRAPPED = { wrap: null } as const;

/** True for a wrapped copy (a present). */
export const isWrapped = (row: { wrap?: unknown }): boolean =>
	row.wrap !== null && row.wrap !== undefined;

/** "A wrapped present cannot be sold. Unwrap it first." */
export const wrappedMessage = (action: string): string =>
	`A wrapped present cannot be ${action}. Unwrap it first.`;

/** Throw ITEM_WRAPPED (409) when `row` is a wrapped copy. */
export function assertNotWrapped(row: { wrap?: unknown }, action: string) {
	if (isWrapped(row)) {
		throw new InventoryError(409, ITEM_WRAPPED, wrappedMessage(action));
	}
}

/**
 * The definitions of `itemIds` that `userId` holds only as wrapped presents:
 * a loadout slot showing one of them is not handed to the game as worn.
 */
export async function wrappedOnlyDefs(
	userId: Id,
	itemIds: readonly Id[],
	session?: mongoose.ClientSession
): Promise<Set<string>> {
	if (itemIds.length === 0) {
		return new Set();
	}
	const wrapped = await InventoryItemModel.distinct(
		"itemId",
		{ itemId: { $in: itemIds }, userId, wrap: { $ne: null } },
		{ session }
	);
	if (wrapped.length === 0) {
		return new Set();
	}
	const plain = new Set(
		(
			await InventoryItemModel.distinct(
				"itemId",
				{ itemId: { $in: wrapped }, userId, ...NOT_WRAPPED },
				{ session }
			)
		).map(String)
	);
	return new Set(wrapped.map(String).filter((id) => !plain.has(id)));
}

/**
 * After a conditional write with `NOT_WRAPPED` matched nothing: throw
 * ITEM_WRAPPED when the owner's copy is there but wrapped, else return so
 * the caller reports its own "gone" error.
 */
export async function refuseIfWrapped(
	filter: { _id: Id; userId: Id },
	action: string,
	session?: mongoose.ClientSession
): Promise<void> {
	const wrapped = await InventoryItemModel.exists({
		...filter,
		wrap: { $ne: null },
	}).session(session ?? null);
	if (wrapped) {
		throw new InventoryError(409, ITEM_WRAPPED, wrappedMessage(action));
	}
}
