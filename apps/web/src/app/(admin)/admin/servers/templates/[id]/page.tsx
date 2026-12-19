import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isObjectId } from "@/components/admin/items/item-pages";
import { requireAdminRole } from "@/components/admin/require-role";
import { TemplatePage } from "@/components/servers/admin/templates/template-page";

export const metadata: Metadata = { title: "Template · Servers admin" };

/** One server template. Mods look; admins and up edit, like the API. */
export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const me = await requireAdminRole("mod", `/admin/servers/templates/${id}`);
	if (!isObjectId(id)) {
		notFound();
	}
	return <TemplatePage canEdit={hasRole(me.user.role, "admin")} id={id} />;
}
