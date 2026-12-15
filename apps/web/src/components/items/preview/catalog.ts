// One catalog item (GET /api/inventory/catalog/:id): the fields a place
// showing an item did not have, such as a sound item's file name. Shared by
// the preview card and the sound buttons, so both use one cached request.
import type { ItemDef } from "@hype/contracts/inventory";

import { api } from "@/lib/api-client";

/** Query key of one catalog item. */
export const catalogItemKey = (itemId: string) =>
	["inventory", "catalog", itemId] as const;

export const fetchCatalogItem = (itemId: string): Promise<ItemDef> =>
	api
		.get<{ item: ItemDef }>(
			`/api/inventory/catalog/${encodeURIComponent(itemId)}`
		)
		.then((res) => res.item);

/** How long a catalog item stays fresh in the query cache. */
export const CATALOG_STALE_MS = 10 * 60_000;
