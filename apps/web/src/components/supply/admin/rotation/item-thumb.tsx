"use client";

import { plainText } from "@hype/contracts/colour-codes";
import type { ReactNode } from "react";
import { ItemImg, itemFrame, QualityTag } from "@/components/items/item-image";
import { fromBasic } from "@/components/items/preview/preview-from";

export interface ThumbItem {
	id: string;
	image: string;
	name: string;
	quality: string;
	type: string;
}

/** An item's name without colour codes. */
export const itemName = (item: { name: string }): string =>
	plainText(item.name);

/** Picture (opens the item card), name, rarity and type of an item. */
export function ItemThumb({
	item,
	children,
}: {
	item: ThumbItem;
	/** More lines under the rarity. */
	children?: ReactNode;
}) {
	return (
		<div className="flex min-w-0 items-center gap-2.5">
			<span
				className="item-frame flex size-10 shrink-0 items-center justify-center bg-background"
				{...itemFrame(item.quality)}
			>
				<ItemImg
					alt=""
					className="p-1"
					iconClassName="size-4"
					image={item.image}
					preview={fromBasic(item)}
					quality={item.quality}
					size={40}
				/>
			</span>
			<div className="min-w-0">
				<p className="truncate font-medium text-sm">{itemName(item)}</p>
				<p className="flex flex-wrap items-center gap-x-2 text-muted-foreground text-xs">
					<QualityTag quality={item.quality} />
					<span>{item.type}</span>
				</p>
				{children}
			</div>
		</div>
	);
}
