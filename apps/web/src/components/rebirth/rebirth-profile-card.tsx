import { REBIRTH_BADGES, rebirthBoost } from "@hype/contracts/rebirth";
import { rebirthPerks } from "@hype/contracts/rebirth-perks";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import type { Route } from "next";
import Link from "next/link";

import { BadgeTrigger } from "@/components/badges/badge-trigger";
import { RebirthBadge3D } from "@/components/badges-3d/badge-3d-kinds";
import { LevelNum } from "@/components/core/num";
import { RebirthMark } from "@/components/rebirth/rebirth-mark";

/**
 * Profile column: rebirths, the boost and perks (#756) they give, the lifetime level and every
 * badge earned (in 3D, #450). The owner also sees it before the first rebirth, as the way
 * to the rebirth page.
 */
export function RebirthProfileCard({
	isOwner,
	lifetimeLevel,
	name,
	rebirths = 0,
	steamId,
}: {
	isOwner: boolean;
	lifetimeLevel: number;
	/** Whose card, for the badge window (#773) its badges open. */
	name?: string;
	rebirths?: number;
	steamId?: string;
}) {
	if (rebirths === 0 && !isOwner) {
		return null;
	}
	const request = { family: "rebirth" as const, name, rebirths, steamId };
	const perks = rebirthPerks(rebirths);
	const perksText =
		perks.creditPct > 0
			? `+${perks.creditPct}% credits · ${perks.chestLuckPct}% chest luck`
			: null;
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Rebirth</CardTitle>
				{isOwner ? (
					<CardAction>
						<Link
							className="font-semibold text-brand-text text-xs hover:underline"
							href={"/rebirth" as Route}
						>
							{rebirths === 0 ? "How it works" : "Your rebirths"}
						</Link>
					</CardAction>
				) : null}
			</CardHeader>
			<CardContent className="space-y-3">
				{rebirths === 0 ? (
					<p className="text-muted-foreground text-sm">No rebirth yet.</p>
				) : (
					<>
						<div className="flex items-center gap-3">
							<BadgeTrigger className="inline-flex" request={request}>
								<RebirthMark count={rebirths} size="lg" />
							</BadgeTrigger>
							<p className="min-w-0 text-sm">
								<span className="block font-semibold">
									{rebirthBoost(rebirths)}x career XP
								</span>
								{perksText ? (
									<span className="block text-xs">{perksText}</span>
								) : null}
								<span className="block text-muted-foreground text-xs">
									Lifetime level <LevelNum value={lifetimeLevel} />
								</span>
							</p>
						</div>
						<ul aria-label="Rebirth badges" className="flex flex-wrap gap-1.5">
							{REBIRTH_BADGES.filter((at) => at <= rebirths).map((at) => (
								<li key={at}>
									<BadgeTrigger className="inline-flex" request={request}>
										<RebirthBadge3D calm rebirths={at} size={40} />
									</BadgeTrigger>
								</li>
							))}
						</ul>
					</>
				)}
			</CardContent>
		</Card>
	);
}
