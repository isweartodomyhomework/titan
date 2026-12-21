"use client";

import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon, UserIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { StaffPage } from "@/components/admin/kit/surface";
import { pageOf } from "@/components/admin/kit/use-url-filters";

import { AdminXpLeaderboard } from "./leaderboard";
import { StaffXpDetail } from "./staff-xp-detail";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** The address of the leaderboard, or of one staff member's page `page`. */
export function adminXpHref(pathname: string, staff?: string, page = 1): Route {
	const qs = new URLSearchParams();
	if (staff) {
		qs.set("staff", staff);
		if (page > 1) {
			qs.set("page", String(page));
		}
	}
	const query = qs.toString();
	return `${pathname}${query ? `?${query}` : ""}` as Route;
}

/**
 * Admin XP (#1164): the staff leaderboard, or one staff member's XP. The
 * staff member (`?staff=`) and the history page (`?page=`) live in the
 * address and every change is a new history entry, so Back and Forward
 * walk through what you looked at.
 */
export function AdminXpConsole({ viewerId }: { viewerId: string }) {
	const router = useRouter();
	const pathname = usePathname();
	const params = useSearchParams();
	const raw = params.get("staff") ?? "";
	const staff = OBJECT_ID.test(raw) ? raw : "";
	const page = pageOf(params.get("page") ?? undefined);
	const goPage = useCallback(
		(next: number) =>
			router.push(adminXpHref(pathname, staff, next), { scroll: false }),
		[pathname, router, staff]
	);

	if (staff) {
		return (
			<StaffPage
				actions={
					<Button
						nativeButton={false}
						render={<Link href={adminXpHref(pathname)} />}
						variant="outline"
					>
						<ArrowLeftIcon />
						All staff
					</Button>
				}
				description="Total and level, today against the daily cap, where the XP came from and every grant and take-back."
				title="Admin XP"
			>
				<StaffXpDetail
					key={staff}
					onPage={goPage}
					page={page}
					self={staff === viewerId}
					userId={staff}
				/>
			</StaffPage>
		);
	}

	return (
		<StaffPage
			actions={
				<Button
					nativeButton={false}
					render={<Link href={adminXpHref(pathname, viewerId)} />}
					variant="outline"
				>
					<UserIcon />
					Your XP
				</Button>
			}
			description="Staff earn admin XP for closed reports, decided appeals, bans and other moderation, time on the servers and hosted events. Levels and ranks come from the total."
			title="Admin XP"
		>
			<AdminXpLeaderboard
				hrefOf={(id) => adminXpHref(pathname, id)}
				viewerId={viewerId}
			/>
		</StaffPage>
	);
}
