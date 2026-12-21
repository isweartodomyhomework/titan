import type { Metadata } from "next";
import { requireAdminRole } from "@/components/admin/require-role";
import { AdminXpConsole } from "@/components/admin-xp/admin-xp-console";

export const metadata: Metadata = { title: "Admin XP" };

/**
 * Admin XP (#1164), every staff member: the leaderboard, and with
 * `?staff=<user id>` one member's XP, sources and history (`&page=`).
 */
export default async function AdminXpPage() {
	const me = await requireAdminRole("mod", "/admin/admin-xp");
	return <AdminXpConsole viewerId={me.user.id} />;
}
