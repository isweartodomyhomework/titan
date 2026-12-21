"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { qualityColor } from "@hype/contracts/items";
import { cn } from "@hype/ui/lib/utils";
import { Num } from "@/components/core/num";

import { ItemImg } from "@/components/items/item-image";
import { ItemThumb } from "@/components/items/item-thumb";
import { ItemHover } from "@/components/items/preview/item-hover";

import type { RewardView } from "./types";

export type RewardTileSize = 32 | 40 | 44 | 48 | 56;

/**
 * A reward's tile; it opens the item preview card (with how many it gives).
 * `tint` draws the campaign tile: the item's quality colour at 15% behind
 * the picture, no frame rule (titan#1329). The ×N badge sits bottom right.
 */
export function RewardTile({
	reward,
	size = 48,
	tint = false,
}: {
	reward: RewardView;
	size?: RewardTileSize;
	tint?: boolean;
}) {
	const many = reward.quantity > 1 && reward.type !== "Display";
	const padding = Math.round(size * (size < 48 ? 0.08 : 0.1));
	return (
		<ItemHover
			item={{
				count: many ? reward.quantity : null,
				description: reward.description,
				image: reward.image,
				itemId: reward.itemId,
				name: reward.name,
				quality: reward.quality,
				type: reward.type,
			}}
			label={plainText(reward.label)}
			render={
				<span className="relative inline-flex shrink-0">
					{tint ? (
						<span
							className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg"
							style={{
								backgroundColor: `color-mix(in srgb, ${qualityColor(reward.quality)} 15%, transparent)`,
								height: size,
								padding,
								width: size,
							}}
						>
							<ItemImg
								alt={plainText(reward.name)}
								image={reward.image}
								quality={reward.quality}
								size={size}
							/>
						</span>
					) : (
						<ItemThumb
							alt={plainText(reward.name)}
							image={reward.image}
							quality={reward.quality}
							size={size}
						/>
					)}
					{many ? (
						<span
							className={cn(
								"absolute -right-1.5 -bottom-1.5 rounded-full bg-background px-1 text-[10px] tabular-nums",
								!tint && "border"
							)}
						>
							<Num value={reward.quantity} />
						</span>
					) : null}
				</span>
			}
		/>
	);
}

export function RewardList({
	rewards,
	empty = "There are no rewards.",
	size,
	tint,
}: {
	empty?: string;
	rewards: RewardView[];
	size?: RewardTileSize;
	tint?: boolean;
}) {
	if (rewards.length === 0) {
		return <p className="text-muted-foreground text-xs">{empty}</p>;
	}
	return (
		<div className="flex flex-wrap gap-2.5">
			{rewards.map((r) => (
				<RewardTile
					key={`${r.itemId}:${r.quantity}`}
					reward={r}
					size={size}
					tint={tint}
				/>
			))}
		</div>
	);
}
