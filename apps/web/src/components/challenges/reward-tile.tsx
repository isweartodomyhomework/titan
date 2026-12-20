"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { Num } from "@/components/core/num";

import { ItemThumb } from "@/components/items/item-thumb";
import { ItemHover } from "@/components/items/preview/item-hover";

import type { RewardView } from "./types";

/** A reward's tile; it opens the item preview card (with how many it gives). */
export function RewardTile({ reward }: { reward: RewardView }) {
	const many = reward.quantity > 1 && reward.type !== "Display";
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
					<ItemThumb
						alt={plainText(reward.name)}
						image={reward.image}
						quality={reward.quality}
						size={48}
					/>
					{many ? (
						<span className="absolute -right-1.5 -bottom-1.5 rounded-full border bg-background px-1 text-[10px] tabular-nums">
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
}: {
	empty?: string;
	rewards: RewardView[];
}) {
	if (rewards.length === 0) {
		return <p className="text-muted-foreground text-xs">{empty}</p>;
	}
	return (
		<div className="flex flex-wrap gap-2.5">
			{rewards.map((r) => (
				<RewardTile key={`${r.itemId}:${r.quantity}`} reward={r} />
			))}
		</div>
	);
}
