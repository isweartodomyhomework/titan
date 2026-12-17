import type { Metadata } from "next";

import { AdminShell } from "@/components/servers/admin/admin-shell";
import { PluginsView } from "@/components/servers/admin/plugins/plugins-view";

export const metadata: Metadata = { title: "Plugins · Servers admin" };

export default function Page() {
	return (
		<AdminShell
			description="What each game server has loaded at its last map start, and a switch per plugin."
			minRole="mod"
			title="Plugins"
		>
			<PluginsView />
		</AdminShell>
	);
}
