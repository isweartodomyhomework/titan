import { hasRole } from "@hype/auth/role-rank";
import { parseConfigKey } from "@hype/contracts/staff-server-configs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { ConfigPage } from "@/components/servers/admin/configs/config-page";

export const metadata: Metadata = { title: "Config · Servers admin" };

/** One config: all servers, a mode pack or a server. Mods look; admins edit. */
export default async function Page({
	params,
}: {
	params: Promise<{ key: string }>;
}) {
	const { key } = await params;
	const me = await requireAdminRole("mod", `/admin/servers/configs/${key}`);
	if (!parseConfigKey(key)) {
		notFound();
	}
	return (
		<ConfigPage canEdit={hasRole(me.user.role, "admin")} configKey={key} />
	);
}
