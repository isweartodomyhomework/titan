"use client";

import type { ServerPlugin } from "@hype/contracts/staff-server-plugins";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import type { ReactNode } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";

import { pendingNote, pluginState, pluginTitle } from "./plugin-model";
import { PluginSwitch } from "./plugin-switch";

function Row({ children, label }: { children: ReactNode; label: string }) {
	return (
		<div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
			<dt className="shrink-0 text-muted-foreground sm:w-28">{label}</dt>
			<dd className="min-w-0 break-words">{children}</dd>
		</div>
	);
}

function switchText(plugin: ServerPlugin): string {
	if (plugin.core) {
		return "A core plugin: titan.tf needs it, so it cannot be switched off.";
	}
	if (!plugin.switchable) {
		return "A map config loads it from plugins/disabled/, so it has no switch here.";
	}
	if (plugin.fromTemplate) {
		return "Off in the server's template. Switch it there, for every server on it.";
	}
	return plugin.wantedOff ? "Switched off by staff." : "On.";
}

/** Everything about one plugin; a drawer from the bottom on a phone. */
export function PluginDetails({
	busy,
	canSwitch,
	onClose,
	onSwitch,
	open,
	plugin,
}: {
	busy: boolean;
	canSwitch: boolean;
	onClose: () => void;
	onSwitch: (plugin: ServerPlugin, on: boolean) => void;
	open: boolean;
	plugin: ServerPlugin | null;
}) {
	const state = plugin ? pluginState(plugin) : null;
	const pending = plugin ? pendingNote(plugin) : null;
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					onClose();
				}
			}}
			open={open && plugin !== null}
		>
			<DialogContent className="sm:max-w-md">
				{plugin && state ? (
					<>
						<DialogHeader>
							<DialogTitle className="break-all">
								{pluginTitle(plugin)}
							</DialogTitle>
							<DialogDescription className="break-all font-mono">
								plugins/{plugin.file}
							</DialogDescription>
						</DialogHeader>
						<dl className="space-y-3 text-sm">
							<Row label="Last report">
								<StatusPill dot tone={state.tone}>
									{state.label}
								</StatusPill>
							</Row>
							<Row label="Version">
								{plugin.version || (
									<span className="text-muted-foreground">Not given</span>
								)}
							</Row>
							{plugin.error ? (
								<Row label="Load error">
									<code className="block whitespace-pre-wrap break-all rounded-md bg-tint px-2 py-1.5 font-mono text-xs">
										{plugin.error}
									</code>
								</Row>
							) : null}
							<Row label="Switch">
								<div className="space-y-2">
									<p>{switchText(plugin)}</p>
									{pending ? (
										<StatusPill dot tone="wait">
											{pending}
										</StatusPill>
									) : null}
								</div>
							</Row>
						</dl>
						{canSwitch && plugin.switchable && !plugin.fromTemplate ? (
							<div className="flex items-center justify-between gap-3 rounded-lg bg-tint px-3 py-2.5">
								<span className="text-sm">On after the next map change</span>
								<PluginSwitch
									busy={busy}
									canSwitch
									onSwitch={(on) => onSwitch(plugin, on)}
									plugin={plugin}
								/>
							</div>
						) : null}
					</>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
