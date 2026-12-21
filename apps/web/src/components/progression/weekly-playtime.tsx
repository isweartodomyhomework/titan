import { qualityColor } from "@hype/contracts/items";
import type { DailiesState } from "@hype/contracts/progression";
import { Badge } from "@hype/ui/components/badge";
import { Progress } from "@hype/ui/components/progress";

import { Section } from "./section";
import { itemLine, tierProgress } from "./weekly-playtime-model";

/**
 * The weekly 10/25/50 h rewards with the hours so far (#1206). Game time and
 * active time on titan.tf or in Titan Desktop add up; each reward arrives on
 * its own the moment the hours reach it, wherever the player is.
 */
export function WeeklyPlaytime({
	tiers,
	weeklyHours,
}: {
	tiers: DailiesState["weekly"];
	weeklyHours: number;
}) {
	return (
		<Section
			action={
				<span className="font-medium text-sm tabular-nums">
					{weeklyHours} h
				</span>
			}
			description="Hours from the last 7 days on titan.tf servers, on titan.tf and in Titan Desktop (a minute in game is not counted twice). Rewards arrive on their own and can be earned again every Monday."
			title="Weekly playtime"
		>
			<ul className="divide-y">
				{tiers.map((tier) => {
					const progress = tierProgress(tier, weeklyHours);
					return (
						<li className="space-y-2 px-3 py-2.5 text-sm" key={tier.key}>
							<div className="flex items-start justify-between gap-3">
								<span className="flex min-w-0 flex-col">
									<span>Play {tier.hours} hours this week</span>
									<span className="text-xs">
										{tier.items.map((item, i) => (
											<span key={item.name}>
												{i > 0 ? (
													<span className="text-muted-foreground"> + </span>
												) : null}
												<span
													className="font-medium"
													style={{ color: qualityColor(item.quality) }}
												>
													{itemLine(item)}
												</span>
											</span>
										))}
									</span>
								</span>
								{tier.claimed ? (
									<Badge>Collected</Badge>
								) : (
									<Badge variant="outline">In progress</Badge>
								)}
							</div>
							<div className="flex items-center gap-2">
								<Progress
									aria-label={`Play ${tier.hours} hours this week`}
									className="flex-1"
									value={progress.percent}
								/>
								<span className="w-20 shrink-0 text-right text-muted-foreground text-xs tabular-nums">
									{progress.text}
								</span>
							</div>
						</li>
					);
				})}
			</ul>
		</Section>
	);
}
