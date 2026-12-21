"use client";

import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon, TrophyIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { PanelTitle } from "@/components/admin/kit/surface";

import { AdminXpLeaderboard } from "./leaderboard";
import { StaffXpDetail } from "./staff-xp-detail";
import {
	STAFF_PARAM,
	staffIdOf,
	TEAM_LEVELS_ID,
	teamLevelsHref,
	XP_PAGE_PARAM,
	xpPageOf,
} from "./team-levels-href";

const TITLE_ID = `${TEAM_LEVELS_ID}-title`;

/**
 * Team levels (#1333, called Admin XP before, #1164), a section of the Team
 * page for every staff member: the leaderboard, or one staff member's level,
 * sources and XP history. The staff member (`?staff=`) and the history page
 * (`?xpPage=`) live in the address and every change is a new history entry,
 * so Back and Forward walk through what you looked at.
 */
export function TeamLevelsSection({ viewerId }: { viewerId: string }) {
	const router = useRouter();
	const params = useSearchParams();
	const query = params.toString();
	const staff = staffIdOf(params.get(STAFF_PARAM));
	const page = xpPageOf(params.get(XP_PAGE_PARAM));
	const hrefOf = useCallback(
		(id?: string, next = 1) => teamLevelsHref(id, next, query),
		[query]
	);
	const goPage = useCallback(
		(next: number) => router.push(hrefOf(staff, next), { scroll: false }),
		[hrefOf, router, staff]
	);

	return (
		<section
			aria-labelledby={TITLE_ID}
			className="scroll-mt-20 space-y-4 pt-2"
			id={TEAM_LEVELS_ID}
		>
			<PanelTitle
				actions={
					staff ? (
						<Button
							nativeButton={false}
							render={<Link href={hrefOf()} />}
							variant="outline"
						>
							<ArrowLeftIcon />
							All staff
						</Button>
					) : (
						<Button
							nativeButton={false}
							render={<Link href={hrefOf(viewerId)} />}
							variant="outline"
						>
							<UserIcon />
							Your XP
						</Button>
					)
				}
				hint={
					staff
						? "Total and level, today against the daily cap, where the XP came from and every grant and take-back."
						: "Staff earn team XP for closed reports, decided appeals, bans and other moderation, time on the servers and hosted events. Levels and ranks come from the total."
				}
				icon={TrophyIcon}
				title={<span id={TITLE_ID}>Team levels</span>}
			/>
			{staff ? (
				<StaffXpDetail
					key={staff}
					onPage={goPage}
					page={page}
					self={staff === viewerId}
					userId={staff}
				/>
			) : (
				<AdminXpLeaderboard hrefOf={(id) => hrefOf(id)} viewerId={viewerId} />
			)}
		</section>
	);
}
