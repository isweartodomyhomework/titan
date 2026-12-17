import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { IpBanForm } from "@/components/admin/ip-bans/ip-ban-form";
import { IpBanList } from "@/components/admin/ip-bans/ip-ban-list";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "IP bans" };

/**
 * IP addresses kept off the official game servers (mod+): banned with a
 * player's account by staff or the anti-cheat, or alone by an admin. The
 * addresses are personal data: only admins get them, and only here.
 */
export default async function IpBansPage() {
	const me = await requireAdminRole("mod", "/admin/ip-bans");
	const isAdmin = hasRole(me.user.role, "admin");
	return (
		<StaffPage
			description={
				isAdmin
					? "Game servers refuse these addresses. Keep them inside the team: never post one in chat, a ticket or on Discord."
					: "Game servers refuse these addresses. Only admins see the address itself."
			}
			title="IP bans"
		>
			<IpBanList isAdmin={isAdmin} viewerId={me.user.id} />
			<IpBanForm isAdmin={isAdmin} />
		</StaffPage>
	);
}
