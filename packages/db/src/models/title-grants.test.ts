// Title grant ledger and title keys (#945): the unique indexes that keep one
// open grant per title and player, and one definition per title key.
import { describe, expect, test } from "bun:test";
import { Types } from "mongoose";

import { StoreItemModel } from "./items";
import { TitleGrantModel } from "./title-grants";

type IndexSpec = [Record<string, unknown>, Record<string, unknown>];

const byName = (indexes: IndexSpec[], name: string) =>
	indexes.find(([, options]) => options.name === name);

describe("title grant models", () => {
	test("one open grant per title and player", () => {
		const index = byName(
			TitleGrantModel.schema.indexes() as IndexSpec[],
			"title_grants_active_unique"
		);
		expect(index?.[0]).toEqual({ key: 1, userId: 1 });
		expect(index?.[1].unique).toBe(true);
		expect(index?.[1].partialFilterExpression).toEqual({
			removedAt: { $type: "null" },
		});
	});

	test("a grant is open until removedAt is set", () => {
		const grant = new TitleGrantModel({
			grantedAt: new Date(),
			key: "role.admin",
			source: "staff",
			userId: new Types.ObjectId(),
		});
		expect(grant.removedAt).toBeNull();
		expect(grant.validateSync()).toBeUndefined();
	});

	test("one store item per title key, only where a key is set", () => {
		const index = byName(
			StoreItemModel.schema.indexes() as IndexSpec[],
			"store_items_title_key_unique"
		);
		expect(index?.[0]).toEqual({ titleKey: 1 });
		expect(index?.[1].unique).toBe(true);
		expect(index?.[1].partialFilterExpression).toEqual({
			titleKey: { $type: "string" },
		});
	});
});
