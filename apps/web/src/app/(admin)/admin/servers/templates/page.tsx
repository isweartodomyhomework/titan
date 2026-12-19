import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { TemplatesView } from "@/components/servers/admin/templates/templates-view";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Templates · Servers admin" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="A map pool, plugins, settings and mode packs in one. Pick the template each server loads; an edit reaches its servers at their next map change."
			minRole="mod"
			title="Templates"
		>
			<TemplatesView canEdit={hasRole(me?.user.role, "admin")} />
		</AdminShell>
	);
}
