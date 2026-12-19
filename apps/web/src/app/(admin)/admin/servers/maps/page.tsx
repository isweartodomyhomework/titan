import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { MapsAdmin } from "@/components/servers/admin/maps-admin";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Maps · Servers admin" };

export default async function Page() {
	const me = await getMe();
	return (
		<AdminShell
			description="Map requests from players, and the map library the Maps page shows."
			minRole="mod"
			title="Maps"
		>
			<MapsAdmin role={me?.user.role ?? "user"} />
		</AdminShell>
	);
}
