"use client";

import type { ServerPlugin } from "@hype/contracts/staff-server-plugins";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";

import { StatusPill } from "@/components/admin/kit/status-pill";

import { pendingNote, pluginState, pluginTitle } from "./plugin-model";
import { PluginSwitch } from "./plugin-switch";

function PluginRow({
	busy,
	canSwitch,
	onOpen,
	onSwitch,
	plugin,
}: {
	busy: boolean;
	canSwitch: boolean;
	onOpen: () => void;
	onSwitch: (on: boolean) => void;
	plugin: ServerPlugin;
}) {
	const state = pluginState(plugin);
	const pending = pendingNote(plugin);
	return (
		<TableRow>
			<TableCell className="max-w-0 pl-4 md:w-[38%]">
				<button
					className="block w-full rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
					onClick={onOpen}
					type="button"
				>
					<span className="block truncate font-medium hover:underline">
						{pluginTitle(plugin)}
					</span>
					<span className="block truncate font-mono text-muted-foreground text-xs">
						{plugin.file}
					</span>
				</button>
			</TableCell>
			<TableCell className="hidden text-muted-foreground md:table-cell">
				{plugin.version || "-"}
			</TableCell>
			<TableCell className="max-w-0 whitespace-normal">
				<div className="flex flex-col items-start gap-1">
					<StatusPill dot tone={state.tone}>
						{state.label}
					</StatusPill>
					{pending ? (
						<span className="text-warning text-xs">{pending}</span>
					) : null}
					{plugin.error ? (
						<span className="hidden max-w-full truncate font-mono text-muted-foreground text-xs md:block">
							{plugin.error}
						</span>
					) : null}
				</div>
			</TableCell>
			<TableCell className="w-px pr-4 text-right">
				<PluginSwitch
					busy={busy}
					canSwitch={canSwitch}
					onSwitch={onSwitch}
					plugin={plugin}
				/>
			</TableCell>
		</TableRow>
	);
}

/**
 * A server's plugins: name and file (opens the details), version, status at
 * the last report and the switch. Version and load error hide on a phone;
 * the details show them.
 */
export function PluginTable({
	busyFile,
	canSwitch,
	onOpen,
	onSwitch,
	plugins,
}: {
	busyFile: string | null;
	canSwitch: boolean;
	onOpen: (plugin: ServerPlugin) => void;
	onSwitch: (plugin: ServerPlugin, on: boolean) => void;
	plugins: readonly ServerPlugin[];
}) {
	return (
		<Table className="table-fixed md:table-auto">
			<TableHeader>
				<TableRow>
					<TableHead className="pl-4">Plugin</TableHead>
					<TableHead className="hidden md:table-cell">Version</TableHead>
					<TableHead>Last report</TableHead>
					<TableHead className="w-24 pr-4 text-right">On</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{plugins.map((plugin) => (
					<PluginRow
						busy={busyFile !== null}
						canSwitch={canSwitch}
						key={plugin.file}
						onOpen={() => onOpen(plugin)}
						onSwitch={(on) => onSwitch(plugin, on)}
						plugin={plugin}
					/>
				))}
			</TableBody>
		</Table>
	);
}
