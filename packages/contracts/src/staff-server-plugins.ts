/**
 * Staff console: the plugins of each game server
 * (`/api/servers/admin/plugins*`, titantf/titan#690).
 *
 * A server reports the plugins SourceMod loaded at every map start
 * (`POST /api/game/v1/plugins/report`) and reads the files staff switched off
 * (`GET /api/game/v1/plugins/wanted`). It moves those to `plugins/disabled/`
 * at the next map change, so a switch here applies then, not at once. A
 * server on a server template also has the template's off plugins off; those
 * are switched in the template (Servers > Templates).
 * Response types only; the rules live in `@hype/game-contract`
 * (domains/server-plugins.ts).
 */

import type { StaffServerPlace } from "./staff-server-place";

/** How a plugin stood at the server's last report. */
export type ServerPluginStatus = "running" | "failed" | "disabled";

export const SERVER_PLUGIN_STATUS_LABELS: Record<ServerPluginStatus, string> = {
	disabled: "Off",
	failed: "Failed to load",
	running: "Running",
};

/** One game server on the plugins list: name, country, region and address. */
export interface PluginServerSummary extends StaffServerPlace {
	/** Plugins per status in the last report. */
	counts: Record<ServerPluginStatus, number>;
	enabled: boolean;
	id: string;
	/** Files switched off, by staff on this server or by its template. */
	offCount: number;
	/** Switches the server has not applied yet (its last report differs). */
	pending: number;
	/** When the server last read the switched-off list; null = never. */
	readAt: string | null;
	/** The revision it got then. */
	readRevision: number | null;
	/** When the server last reported its plugins; null = never. */
	reportedAt: string | null;
	/**
	 * Goes up by one with every switch and every change of the template's off
	 * list; 0 = never switched.
	 */
	revision: number;
	/** The server template the server is on; null when none. */
	template: { id: string; name: string } | null;
}

export interface PluginServerList {
	items: PluginServerSummary[];
}

/** One plugin of a server: its last report plus what staff want. */
export interface ServerPlugin {
	/** titan-api.smx and titan-server.smx: never switched off. */
	core: boolean;
	/** SourceMod's load error ("" unless it failed). */
	error: string;
	/** File relative to `plugins/`, e.g. `titan-mvm.smx`. */
	file: string;
	/** Off because the server's template has it off (switched there). */
	fromTemplate: boolean;
	/** `myinfo` name ("" when unknown). */
	name: string;
	/** The server has not applied the switch yet: it does at the next map change. */
	pending: boolean;
	/** Null: not in the last report (a file staff switched off that is gone). */
	status: ServerPluginStatus | null;
	/** Has a switch: not core, and not loaded from `plugins/disabled/` by a map config. */
	switchable: boolean;
	version: string;
	/** Staff switched it off, here or in the server's template. */
	wantedOff: boolean;
}

export interface ServerPluginList {
	plugins: ServerPlugin[];
	server: PluginServerSummary;
}
