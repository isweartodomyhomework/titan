// What the plugins page shows for each plugin: its state, the note on a
// switch the server has not applied yet, and the search and filter chips.
import {
	SERVER_PLUGIN_STATUS_LABELS,
	type ServerPlugin,
} from "@hype/contracts/staff-server-plugins";

import type { Tone } from "@/components/admin/kit/status-pill";

export const PLUGIN_FILTERS = [
	"all",
	"running",
	"failed",
	"off",
	"waiting",
] as const;
export type PluginFilter = (typeof PLUGIN_FILTERS)[number];

const FILTER_LABELS: Record<PluginFilter, string> = {
	all: "All",
	failed: "Failed",
	off: "Off",
	running: "Running",
	waiting: "Waiting for map change",
};

/** Search and chips show from this many plugins up. */
export const LONG_LIST = 9;

export const isPluginFilter = (value: string): value is PluginFilter =>
	(PLUGIN_FILTERS as readonly string[]).includes(value);

const FILTER_TEST: Record<PluginFilter, (plugin: ServerPlugin) => boolean> = {
	all: () => true,
	failed: (p) => p.status === "failed",
	off: (p) => p.wantedOff || p.status === "disabled",
	running: (p) => p.status === "running",
	waiting: (p) => p.pending,
};

/** Does the plugin pass the chip and the search (file or name, any case)? */
export function pluginMatches(
	plugin: ServerPlugin,
	filter: PluginFilter,
	search: string
): boolean {
	if (!FILTER_TEST[filter](plugin)) {
		return false;
	}
	const needle = search.trim().toLowerCase();
	return (
		needle === "" ||
		plugin.file.toLowerCase().includes(needle) ||
		plugin.name.toLowerCase().includes(needle)
	);
}

/** The chips with their counts; the empty ones (but All) are left out. */
export function pluginFilterOptions(plugins: readonly ServerPlugin[]) {
	return PLUGIN_FILTERS.map((value) => ({
		count: plugins.filter(FILTER_TEST[value]).length,
		label: FILTER_LABELS[value],
		value,
	})).filter((option) => option.value === "all" || option.count > 0);
}

/** The status pill of a plugin as of the server's last report. */
export function pluginState(plugin: ServerPlugin): {
	label: string;
	tone: Tone;
} {
	switch (plugin.status) {
		case "running":
			return { label: SERVER_PLUGIN_STATUS_LABELS.running, tone: "good" };
		case "failed":
			return { label: SERVER_PLUGIN_STATUS_LABELS.failed, tone: "bad" };
		case "disabled":
			return { label: SERVER_PLUGIN_STATUS_LABELS.disabled, tone: "neutral" };
		default:
			return { label: "Not in the last report", tone: "neutral" };
	}
}

/** A switch the server has not applied yet, in words; null when none. */
export function pendingNote(plugin: ServerPlugin): string | null {
	if (!plugin.pending) {
		return null;
	}
	return plugin.wantedOff
		? "Goes off at the next map change"
		: "Comes back on at the next map change";
}

/** The title of a plugin: its own name, else its file. */
export const pluginTitle = (plugin: ServerPlugin): string =>
	plugin.name || plugin.file;
