import { TrophyIcon } from "lucide-react";

import type { AdminNavItem } from "@/config/admin-nav";

/** The staff console page of admin XP (#1164), in the People group. */
export const ADMIN_XP_HREF = "/admin/admin-xp";

export const ADMIN_XP_NAV_ITEM: AdminNavItem = {
	description: "Staff XP, levels and ranks, with what each one earned",
	href: ADMIN_XP_HREF,
	icon: TrophyIcon,
	// Same role as GET /api/admin/admin-xp: every staff member.
	minRole: "mod",
	title: "Admin XP",
};
