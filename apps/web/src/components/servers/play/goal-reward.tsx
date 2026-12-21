"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { qualityColor } from "@hype/contracts/items";
import type { PlayLiveGoal } from "@hype/contracts/play-live";

import { Num } from "@/components/core/num";
import { ItemThumb } from "@/components/items/item-thumb";
import { ItemHover } from "@/components/items/preview/item-hover";
import { fromItemDef } from "@/components/items/preview/preview-from";

/**
 * The community goal's reward on the Live now card (#1113): the item itself
 * (the Legendary chest) with its picture and its name in its quality colour,
 * opening the item preview like the backpack (hover, focus or a long press),
 * and the viewer's points as a small stat beside it, not a sentence. Without
 * the catalog item it falls back to the reward's name.
 */
export function GoalReward({
	points,
	week,
}: {
	points: number | undefined;
	week: Pick<PlayLiveGoal, "reward" | "rewardItem">;
}) {
	const item = week.rewardItem;
	const name = item ? plainText(item.name) : week.reward;
	const mine = points && points > 0 ? points : null;
	return (
		<div className="mt-3 flex items-center gap-3">
			<div className="flex min-w-0 flex-1 items-center gap-2.5">
				{item ? (
					<ItemHover
						item={fromItemDef(item)}
						label={`Reward: ${name}`}
						render={
							<span className="inline-flex shrink-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
								<ItemThumb
									alt={name}
									className="rounded-xl"
									image={item.image}
									quality={item.quality}
									size={44}
								/>
							</span>
						}
					/>
				) : null}
				<p className="flex min-w-0 flex-col leading-tight">
					<span className="text-[11px] text-muted-foreground">
						Everyone who helps gets
					</span>
					<span
						className="truncate font-semibold text-sm"
						style={item ? { color: qualityColor(item.quality) } : undefined}
					>
						{name}
					</span>
				</p>
			</div>
			{mine === null ? null : (
				<p className="flex shrink-0 flex-col items-end leading-tight">
					<b className="font-display font-extrabold text-sm tabular-nums">
						<Num value={mine} />
					</b>
					<span className="text-[11px] text-muted-foreground">your points</span>
				</p>
			)}
		</div>
	);
}
