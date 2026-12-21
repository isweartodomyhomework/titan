"use client";

import type { AdminUserPage } from "@hype/contracts/admin";
import type { AdminXpEventRow, AdminXpSummary } from "@hype/contracts/admin-xp";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";

/** GET /api/admin/admin-xp/:userId: one staff member's XP and a page of events. */
export interface AdminXpDetail {
	events: AdminXpEventRow[];
	nextCursor?: string | null;
	summary: AdminXpSummary;
}

/** Who a leaderboard row is, as the website shows them. */
export interface StaffIdentity {
	avatar: string | null;
	name: string;
	steamId: string;
}

/**
 * A row may name its staff member itself; the console reads these fields
 * when the API sends them and the staff directory otherwise.
 */
type LeaderRow = AdminXpSummary & Partial<StaffIdentity>;

const ADMIN_XP_KEY = ["admin", "admin-xp"] as const;
/** The most rows GET /api/admin/users answers per page. */
const DIRECTORY_PAGE = 50;
/** Enough pages for any team (500 staff). */
const DIRECTORY_MAX_PAGES = 10;

/** Every staff member's XP, highest first. */
export function useAdminXpLeaderboard() {
	return useQuery({
		queryFn: () => api.get<LeaderRow[]>("/api/admin/admin-xp"),
		queryKey: ADMIN_XP_KEY,
	});
}

/**
 * Names, faces and SteamIDs of the current staff (GET /api/admin/users with
 * `staff=1`, the same list every staff member can search), by user id.
 */
export function useStaffDirectory() {
	return useQuery({
		queryFn: async () => {
			const pageOf = (page: number) =>
				api.get<AdminUserPage>("/api/admin/users", {
					limit: DIRECTORY_PAGE,
					page,
					sort: "name",
					staff: "1",
				});
			const first = await pageOf(1);
			const more = Math.min(first.pages, DIRECTORY_MAX_PAGES) - 1;
			const rest = await Promise.all(
				Array.from({ length: Math.max(0, more) }, (_, i) => pageOf(i + 2))
			);
			const byId = new Map<string, StaffIdentity>();
			for (const u of [first, ...rest].flatMap((p) => p.items)) {
				byId.set(u.id, { avatar: u.avatar, name: u.name, steamId: u.steamId });
			}
			return byId;
		},
		queryKey: ["admin", "admin-xp", "staff-directory"],
		staleTime: 5 * 60_000,
	});
}

/** The identity a row carries, else the directory's; null for former staff. */
export function identityOf(
	row: LeaderRow | undefined,
	directory: Map<string, StaffIdentity> | undefined,
	userId: string
): StaffIdentity | null {
	if (row?.name && row.steamId) {
		return { avatar: row.avatar ?? null, name: row.name, steamId: row.steamId };
	}
	return directory?.get(userId) ?? null;
}

/**
 * One staff member's summary and event history, loaded page by page up to
 * `page` (the API pages with a cursor; the page number lives in the URL).
 */
export function useAdminXpDetail(userId: string) {
	return useInfiniteQuery({
		getNextPageParam: (last: AdminXpDetail) => last.nextCursor ?? undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<AdminXpDetail>(
				`/api/admin/admin-xp/${encodeURIComponent(userId)}`,
				{ cursor: pageParam }
			),
		queryKey: [...ADMIN_XP_KEY, userId],
	});
}
