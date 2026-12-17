import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { ConfigsView } from "@/components/servers/admin/configs/configs-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	title: "Packs and configs · Servers admin",
};

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="Plugins and settings for all servers, each mode pack and each server, in one place."
			minRole="mod"
			title="Packs and configs"
		>
			<ConfigsView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
