import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { HostPage } from "@/components/servers/admin/hosts/host-page";

export const metadata: Metadata = { title: "Server machine · Servers admin" };

/** One game server's machine. Mods see its status; admins and up the rest, like the API. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const me = await requireAdminRole("mod", `/admin/servers/hosts/${id}`);
	if (!isObjectId(id)) {
		notFound();
	}
	return (
		<HostPage
			canAdmin={hasRole(me.user.role, "admin")}
			canRoot={hasRole(me.user.role, "root")}
			id={id}
		/>
	);
}
