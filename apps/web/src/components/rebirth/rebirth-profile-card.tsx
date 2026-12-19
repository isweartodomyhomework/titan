import { REBIRTH_BADGES, rebirthBoost } from "@hype/contracts/rebirth";
import {
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import type { Route } from "next";
import Link from "next/link";

import { LevelNum } from "@/components/core/num";
import { RebirthBadgeArt } from "@/components/rebirth/rebirth-badge-art";
import { RebirthMark } from "@/components/rebirth/rebirth-mark";

/**
 * Profile column: rebirths, the boost they give, the lifetime level and every
 * badge earned. The owner also sees it before the first rebirth, as the way
 * to the rebirth page.
 */
export function RebirthProfileCard({
	isOwner,
	lifetimeLevel,
	rebirths = 0,
}: {
	isOwner: boolean;
	lifetimeLevel: number;
	rebirths?: number;
}) {
	if (rebirths === 0 && !isOwner) {
		return null;
	}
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
							<RebirthMark count={rebirths} size="lg" />
							<p className="min-w-0 text-sm">
								<span className="block font-semibold">
									{rebirthBoost(rebirths)}x career XP
								</span>
								<span className="block text-muted-foreground text-xs">
									Lifetime level <LevelNum value={lifetimeLevel} />
								</span>
							</p>
						</div>
						<ul aria-label="Rebirth badges" className="flex flex-wrap gap-1.5">
							{REBIRTH_BADGES.filter((at) => at <= rebirths).map((at) => (
								<li key={at}>
									<RebirthBadgeArt rebirths={at} size={40} />
								</li>
							))}
						</ul>
					</>
				)}
			</CardContent>
		</Card>
	);
}
