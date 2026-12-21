import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { StaffManager } from "@/components/admin/staff-manager";
import { TeamLevelsSection } from "@/components/admin-xp/team-levels";

export const metadata: Metadata = { title: "Team" };

/**
 * Team (legacy manage.php). Every staff member sees the Team levels section
 * (#1333, Admin XP before); root also manages who is on the team above it.
 * The manager renders the page frame.
 */
export default async function AdminStaffPage() {
	const me = await requireAdminRole("mod", "/admin/staff");
	const levels = <TeamLevelsSection viewerId={me.user.id} />;
	if (!hasRole(me.user.role, "root")) {
		return (
			<StaffPage
				description="Staff levels and ranks from team XP, and where each one's XP came from."
				title="Team"
			>
				{levels}
			</StaffPage>
		);
	}
	return <StaffManager viewerId={me.user.id}>{levels}</StaffManager>;
}
