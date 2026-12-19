"use client";

import { useQuery } from "@tanstack/react-query";
import { Volume2Icon } from "lucide-react";

import { isSoundItemType } from "@/lib/item-sounds";

import { CATALOG_STALE_MS, catalogItemKey, fetchCatalogItem } from "./catalog";
import type { SoundItemRef } from "./item-sound";
import { soundPackSummary } from "./sound-pack";

/**
 * "Sound pack · 13 sounds" under a sound item's description in the shop and
 * inventory inspect windows (#315). Nothing for items with one sound. A place
 * without the item's function passes its `itemId`; the function is read from
 * the catalog (the same cached request as the preview and play buttons).
 */
export function SoundPackNote({ item }: { item: SoundItemRef }) {
	const itemId = item.itemId ?? "";
	const { data } = useQuery({
		enabled:
			!item.function && Boolean(itemId) && isSoundItemType(item.type),
		queryFn: () => fetchCatalogItem(itemId),
		queryKey: catalogItemKey(itemId),
		staleTime: CATALOG_STALE_MS,
	});
	const pack = soundPackSummary(
		item.type ?? data?.type,
		item.function ?? data?.function
	);
	if (!pack) {
		return null;
	}
	return (
		<p className="flex gap-2 rounded-md bg-muted/60 p-2.5 text-muted-foreground text-xs">
			<Volume2Icon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
			<span>
				<span className="font-semibold text-foreground">
					Sound pack · {pack.sounds} sounds
				</span>{" "}
				{pack.detail}
			</span>
		</p>
	);
}
