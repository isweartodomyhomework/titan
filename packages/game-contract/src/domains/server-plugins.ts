// Domain contract: server-admin, the plugins of each game server
// (titantf/titan#690). Staff switch plugins on and off per server in the admin
// panel (Servers > Plugins); the server applies it at the next map change.
//
//   POST /plugins/report   at every map start: what SourceMod has loaded
//   GET  /plugins/wanted   which plugins staff want off (ETag/304)
//
// The server moves each file of `off` from `plugins/` to `plugins/disabled/`
// at the next map change, and back when it leaves the list. Core plugins are
// never in `off`: the API refuses to switch them off.
import { z } from "zod";

import { optionalText } from "../common";
import { TemplateApplied, TemplateRef } from "./template-ref";

/**
 * How a plugin stands on the server:
 * - `running`: loaded and running;
 * - `failed`: SourceMod could not load it (`error` says why);
 * - `disabled`: in `plugins/disabled/` because staff switched it off.
 */
export const PLUGIN_STATUSES = ["running", "failed", "disabled"] as const;
export type PluginStatus = (typeof PLUGIN_STATUSES)[number];

/**
 * Plugins the server needs to talk to titan.tf: the API refuses to switch
 * them off and the admin panel shows no switch for them.
 */
export const PLUGIN_CORE_FILES = ["titan-api.smx", "titan-server.smx"] as const;

/** Most plugins in one report (the whole body must also fit in 64 KB). */
export const PLUGIN_REPORT_MAX = 150;
export const PLUGIN_FILE_MAX = 128;
export const PLUGIN_NAME_MAX = 64;
export const PLUGIN_VERSION_MAX = 32;
export const PLUGIN_ERROR_MAX = 200;

/**
 * A plugin file as SourceMod names it, relative to `plugins/`: letters,
 * digits, `_ . + -`, up to three folders, ending in `.smx`, no `..`.
 */
const PLUGIN_FILE_RE =
	/^(?:[A-Za-z0-9_+-][A-Za-z0-9_.+-]*\/){0,3}[A-Za-z0-9_+-][A-Za-z0-9_.+-]*\.smx$/;

export const isPluginFile = (file: string): boolean =>
	file.length <= PLUGIN_FILE_MAX &&
	PLUGIN_FILE_RE.test(file) &&
	!file.includes("..");

/** A core plugin (any case): never switched off. */
export const isCorePlugin = (file: string): boolean =>
	(PLUGIN_CORE_FILES as readonly string[]).includes(file.toLowerCase());

/**
 * May staff switch this plugin? Not a core plugin, and not one a map config
 * loads from `plugins/disabled/` (it is not in `plugins/` to be moved).
 */
export const isSwitchablePlugin = (file: string): boolean =>
	isPluginFile(file) &&
	!isCorePlugin(file) &&
	!file.toLowerCase().startsWith("disabled/");

export const PluginFile = z
	.string()
	.refine(isPluginFile, "Not a plugin file (name.smx, relative to plugins/)");

/** One plugin of a report. Longer texts are cut, not refused. */
export const PluginReportEntry = z.object({
	/** SourceMod's load error, for `failed` ("" otherwise). */
	error: optionalText(PLUGIN_ERROR_MAX),
	/** File relative to `plugins/`, e.g. `titan-mvm.smx`. */
	file: PluginFile,
	/** `myinfo` name ("" when unknown, e.g. a plugin that failed to load). */
	name: optionalText(PLUGIN_NAME_MAX),
	status: z.enum(PLUGIN_STATUSES),
	/** `myinfo` version ("" when unknown). */
	version: optionalText(PLUGIN_VERSION_MAX),
});
export type PluginReportEntry = z.infer<typeof PluginReportEntry>;

/**
 * `POST /plugins/report` (server token), at every map start: every plugin
 * SourceMod has loaded or failed to load, plus every file the server moved to
 * `plugins/disabled/` because it is in `off`. Those are sent with status
 * `disabled` under the name they have when on (`foo.smx`, not
 * `disabled/foo.smx`). Replaces the last report. `template`: the server
 * template the server applied at this map start (null: none; left out by a
 * server without templates).
 */
export const PluginReportBody = z.object({
	plugins: z
		.array(PluginReportEntry)
		.max(PLUGIN_REPORT_MAX)
		.refine(
			(plugins) =>
				new Set(plugins.map((p) => p.file.toLowerCase())).size ===
				plugins.length,
			"Each file once"
		),
	template: TemplateApplied.nullable().optional(),
});
export type PluginReportBody = z.infer<typeof PluginReportBody>;

export const PluginReportResponse = z.object({ ok: z.literal(true) });
export type PluginReportResponse = z.infer<typeof PluginReportResponse>;

/**
 * `GET /plugins/wanted` (server token, ETag/304): the plugins staff switched
 * off on the calling server, together with the plugins the server's template
 * has off (`template`, null: none). `revision` goes up by one with every
 * switch and every change of the template's off list (0: never switched);
 * `off` never holds a core plugin.
 */
export const PluginWantedResponse = z.object({
	off: z.array(PluginFile),
	revision: z.number().int().min(0),
	template: TemplateRef.nullable(),
});
export type PluginWantedResponse = z.infer<typeof PluginWantedResponse>;
