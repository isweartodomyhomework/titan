"use client";

import { plainText } from "@hype/contracts/colour-codes";
import type { SantaGiftableItem } from "@hype/contracts/secret-santa";
import { cn } from "@hype/ui/lib/utils";
import { Credits } from "@/components/core/num";
import { ItemImg, itemFrame } from "@/components/items/item-image";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { SKULLET_BLOCK, useIsSample } from "@/components/site/skullet";

/** One copy: its art in the quality frame, its name and shop value. */
export function GiftItem({
	item,
	className,
	onDesk = false,
	artOnly = false,
}: {
	item: SantaGiftableItem;
	className?: string;
	/** Drawn on the dark desk: the value takes the desk's soft ink. */
	onDesk?: boolean;
	/** Only the framed art (the gift tray). */
	artOnly?: boolean;
}) {
	const isSample = useIsSample();
	return (
		<span className={cn("flex min-w-0 flex-col gap-1.5", className)}>
			{isSample ? (
				<span className="aspect-square rounded-xl" {...SKULLET_BLOCK} />
			) : (
				<span
					className="item-frame flex aspect-square items-center justify-center overflow-hidden rounded-xl"
					{...itemFrame(item.quality)}
				>
					<ItemImg
						alt={`${item.quality} ${plainText(item.name)}`}
						className="p-1.5"
						image={item.image}
						preview={{
							image: item.image,
							itemId: item.itemId,
							name: item.name,
							quality: item.quality,
							type: item.type,
						}}
						quality={item.quality}
					/>
				</span>
			)}
			{artOnly ? null : (
				<>
					<span className="line-clamp-2 font-medium text-xs leading-tight">
						<ColouredText text={item.name} />
					</span>
					<span
						className={cn(
							"text-xs tabular-nums",
							onDesk ? "sd-desk-soft" : "text-muted-foreground"
						)}
					>
						<Credits cents={item.valueCents} />
					</span>
				</>
			)}
		</span>
	);
}
