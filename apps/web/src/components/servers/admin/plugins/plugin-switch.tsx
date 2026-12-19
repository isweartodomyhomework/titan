"use client";

import type { ServerPlugin } from "@hype/contracts/staff-server-plugins";
import { Switch } from "@hype/ui/components/switch";

import { StatusPill } from "@/components/admin/kit/status-pill";

/**
 * The on/off switch of one plugin, for admins. Core plugins and plugins a map
 * config loads from `plugins/disabled/` have none, nor has a plugin the
 * server's template has off (switched there); mods see the state in words.
 */
export function PluginSwitch({
	busy,
	canSwitch,
	onSwitch,
	plugin,
}: {
	busy: boolean;
	canSwitch: boolean;
	onSwitch: (on: boolean) => void;
	plugin: ServerPlugin;
}) {
	if (plugin.core) {
		return <StatusPill tone="accent">Always on</StatusPill>;
	}
	if (!plugin.switchable) {
		return <span className="text-muted-foreground text-sm">Map config</span>;
	}
	if (plugin.fromTemplate) {
		return (
			<span className="text-muted-foreground text-sm">Off by template</span>
		);
	}
	if (!canSwitch) {
		return (
			<span className="text-muted-foreground text-sm">
				{plugin.wantedOff ? "Switched off" : "On"}
			</span>
		);
	}
	return (
		<Switch
			aria-label={`${plugin.file} on`}
			checked={!plugin.wantedOff}
			disabled={busy}
			onCheckedChange={onSwitch}
		/>
	);
}
