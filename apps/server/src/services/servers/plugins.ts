// The plugins of each game server (titantf/titan#690). A server reports what
// SourceMod loaded at every map start and reads the files staff switched off;
// it moves those to `plugins/disabled/` at the next map change. Staff see the
// last report and switch plugins in the admin panel (Servers > Plugins).
// Core plugins (titan-api, titan-server) are never switched off. A server on
// a server template also has the template's off plugins off (./templates).
import type {
	PluginServerList,
	PluginServerSummary,
	ServerPlugin,
	ServerPluginList,
	ServerPluginStatus,
} from "@hype/contracts/staff-server-plugins";
import { GameServerModel, type mongoose, ServerPluginsModel } from "@hype/db";
import { isObjectIdString } from "@hype/db/lib/text";
import { withTransaction } from "@hype/db/lib/tx";
import {
	isCorePlugin,
	isPluginFile,
	isSwitchablePlugin,
	PLUGIN_REPORT_MAX,
	type PluginReportEntry,
	type PluginWantedResponse,
	type TemplateApplied,
} from "@hype/game-contract";

import { badRequest, HttpError, notFound } from "../../lib/errors";
import {
	byPlace,
	connectTarget,
	STAFF_PLACE_FIELDS,
	staffPlace,
} from "./format";
import { liveHostnames } from "./live-names";
import {
	type TemplateDoc,
	templateOfServer,
	templateRef,
	templatesByServer,
} from "./templates/lookup";
import { templateOff, wantedOff } from "./templates/resolve";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export const PLUGIN_CORE = {
	code: "PLUGIN_CORE",
	description: "A core plugin (titan-api, titan-server) is never switched off",
	status: 409,
};
export const PLUGIN_LOCKED = {
	code: "PLUGIN_LOCKED",
	description:
		"A plugin a map config loads from plugins/disabled/ has no switch",
	status: 409,
};
export const PLUGIN_TEMPLATE = {
	code: "PLUGIN_TEMPLATE",
	description: "The server's template has this plugin off; switch it there",
	status: 409,
};
export const PLUGIN_UNKNOWN = {
	code: "PLUGIN_UNKNOWN",
	description: "The server has not reported this plugin",
	status: 404,
};

/** A read of the same revision is written at most once a minute. */
const READ_WRITE_MS = 60_000;

interface ReportedPlugin {
	error: string;
	file: string;
	name: string;
	status: ServerPluginStatus;
	version: string;
}

interface PluginsDoc {
	_id: Id;
	off: string[];
	plugins: ReportedPlugin[];
	readAt: Date | null;
	readRevision: number | null;
	reportedAt: Date | null;
	reportedTemplateId?: Id | null;
	reportedTemplateRevision?: number | null;
	revision: number;
	serverId: Id;
	templateChanges?: number;
}

interface ServerRow {
	_id: Id;
	address: string;
	alias?: string | null;
	countryId?: string | null;
	enabled?: boolean | null;
	flagId?: string | null;
	region?: string | null;
}

const SERVER_FIELDS = `${STAFF_PLACE_FIELDS} enabled`;
const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

/** The `revision` the server reads: staff switches plus template changes. */
const revisionOf = (doc: PluginsDoc | null) =>
	(doc?.revision ?? 0) + (doc?.templateChanges ?? 0);

/* ------------------------------- game server ------------------------------- */

/**
 * POST /api/game/v1/plugins/report: replaces the server's last report.
 * `template`: what the server applied at this map start (null or left out:
 * none, or a server without templates).
 */
export async function recordPluginReport(
	serverId: Id,
	plugins: readonly PluginReportEntry[],
	template?: TemplateApplied | null,
	now = new Date()
): Promise<void> {
	const known = template && isObjectIdString(template.id) ? template : null;
	await ServerPluginsModel.updateOne(
		{ serverId },
		{
			$set: {
				plugins,
				reportedAt: now,
				reportedTemplateId: known?.id ?? null,
				reportedTemplateRevision: known?.revision ?? null,
			},
		},
		{ upsert: true }
	);
}

/**
 * GET /api/game/v1/plugins/wanted: the files staff want off on this server,
 * its own switches and its template's.
 */
export async function wantedPlugins(
	serverId: Id,
	now = new Date()
): Promise<PluginWantedResponse> {
	const [doc, template] = await Promise.all([
		ServerPluginsModel.findOne({ serverId }).lean<PluginsDoc>(),
		templateOfServer(serverId),
	]);
	const revision = revisionOf(doc);
	const age = now.getTime() - (doc?.readAt?.getTime() ?? 0);
	if (doc?.readRevision !== revision || age >= READ_WRITE_MS) {
		await ServerPluginsModel.updateOne(
			{ serverId },
			{ $set: { readAt: now, readRevision: revision } },
			{ upsert: true }
		);
	}
	return {
		// Never a core plugin, whatever is stored.
		off: wantedOff(doc?.off ?? [], template?.plugins),
		revision,
		template: template ? templateRef(template) : null,
	};
}

/* ---------------------------------- staff ---------------------------------- */

/** Has the server still to apply what staff want for this file? */
const isPending = (status: ServerPluginStatus | null, off: boolean) =>
	off ? status === "running" || status === "failed" : status === "disabled";

function pluginsOf(
	doc: PluginsDoc | null,
	template: TemplateDoc | null
): ServerPlugin[] {
	const byTemplate = new Set(
		templateOff(template?.plugins ?? []).map((file) => file.toLowerCase())
	);
	const fromTemplate = (file: string) => byTemplate.has(file.toLowerCase());
	const off = new Set(wantedOff(doc?.off ?? [], template?.plugins));
	const rows: ServerPlugin[] = (doc?.plugins ?? []).map((plugin) => {
		const isOff = off.has(plugin.file) || fromTemplate(plugin.file);
		return {
			core: isCorePlugin(plugin.file),
			error: plugin.error,
			file: plugin.file,
			fromTemplate: fromTemplate(plugin.file),
			name: plugin.name,
			pending: isPending(plugin.status, isOff),
			status: plugin.status,
			switchable: isSwitchablePlugin(plugin.file),
			version: plugin.version,
			wantedOff: isOff,
		};
	});
	const reported = new Set(rows.map((row) => row.file.toLowerCase()));
	for (const file of off) {
		if (!reported.has(file.toLowerCase())) {
			rows.push({
				core: false,
				error: "",
				file,
				fromTemplate: fromTemplate(file),
				name: "",
				pending: false,
				status: null,
				switchable: true,
				version: "",
				wantedOff: true,
			});
		}
	}
	return rows.sort((a, b) =>
		a.file.localeCompare(b.file, "en", { sensitivity: "base" })
	);
}

function summaryOf(
	server: ServerRow,
	doc: PluginsDoc | null,
	template: TemplateDoc | null,
	hostname?: string
): PluginServerSummary {
	const counts: Record<ServerPluginStatus, number> = {
		disabled: 0,
		failed: 0,
		running: 0,
	};
	for (const plugin of doc?.plugins ?? []) {
		counts[plugin.status] += 1;
	}
	const pending = pluginsOf(doc, template).filter((plugin) => plugin.pending);
	return {
		...staffPlace(server, hostname),
		counts,
		enabled: server.enabled !== false,
		id: String(server._id),
		offCount: wantedOff(doc?.off ?? [], template?.plugins).length,
		pending: pending.length,
		readAt: iso(doc?.readAt),
		readRevision: doc?.readRevision ?? null,
		reportedAt: iso(doc?.reportedAt),
		revision: revisionOf(doc),
		template: template
			? { id: String(template._id), name: template.name }
			: null,
	};
}

/** Every game server with a summary of its last report. */
export async function listPluginServers(): Promise<PluginServerList> {
	const [servers, docs, names, templates] = await Promise.all([
		GameServerModel.find().select(SERVER_FIELDS).lean<ServerRow[]>(),
		ServerPluginsModel.find().lean<PluginsDoc[]>(),
		liveHostnames(),
		templatesByServer(),
	]);
	const docOf = new Map(docs.map((doc) => [String(doc.serverId), doc]));
	return {
		items: servers
			.map((server) =>
				summaryOf(
					server,
					docOf.get(String(server._id)) ?? null,
					templates.get(String(server._id)) ?? null,
					names.get(String(server._id))
				)
			)
			.sort(byPlace),
	};
}

async function serverOrThrow(id: string, session?: Session) {
	const server = await GameServerModel.findById(id)
		.select(SERVER_FIELDS)
		.session(session ?? null)
		.lean<ServerRow>();
	if (!server) {
		throw notFound("Game server not found");
	}
	return server;
}

/** One server's plugins, from its last report and the staff switches. */
export async function serverPlugins(id: string): Promise<ServerPluginList> {
	const server = await serverOrThrow(id);
	const [doc, template] = await Promise.all([
		ServerPluginsModel.findOne({ serverId: server._id }).lean<PluginsDoc>(),
		templateOfServer(server._id),
	]);
	return {
		plugins: pluginsOf(doc, template),
		server: summaryOf(server, doc, template),
	};
}

/** Runs in the transaction of a switch: the staff log row belongs to it. */
export type LogSwitch = (text: string, session: Session) => Promise<unknown>;

function refuseUnswitchable(file: string) {
	if (!isPluginFile(file)) {
		throw badRequest("Not a plugin file (name.smx, relative to plugins/)");
	}
	if (isCorePlugin(file)) {
		throw new HttpError(
			409,
			PLUGIN_CORE.code,
			`${file} is a core plugin: the server needs it to talk to titan.tf, so it stays on.`
		);
	}
	if (!isSwitchablePlugin(file)) {
		throw new HttpError(
			409,
			PLUGIN_LOCKED.code,
			`${file} is loaded from plugins/disabled/ by a map config and has no switch.`
		);
	}
}

/**
 * Switch one plugin on or off on one server. Written to the list the server
 * reads; it applies at the next map change. Only a plugin the server reported
 * (or one already switched off) can be switched.
 */
export async function switchPlugin(
	id: string,
	file: string,
	on: boolean,
	log: LogSwitch,
	now = new Date()
): Promise<ServerPluginList> {
	refuseUnswitchable(file);
	await withTransaction(async (session) => {
		const server = await serverOrThrow(id, session);
		const doc = await ServerPluginsModel.findOne({ serverId: server._id })
			.session(session)
			.lean<PluginsDoc>();
		const template = await templateOfServer(server._id, session);
		const byTemplate = templateOff(template?.plugins ?? []).some(
			(off) => off.toLowerCase() === file.toLowerCase()
		);
		if (template && byTemplate) {
			throw new HttpError(
				409,
				PLUGIN_TEMPLATE.code,
				`${file} is off in the template ${template.name}. Switch it in the template, for every server on it.`
			);
		}
		const isOff = doc?.off.includes(file) ?? false;
		const known =
			isOff || (doc?.plugins.some((plugin) => plugin.file === file) ?? false);
		if (!(doc && known)) {
			throw new HttpError(
				404,
				PLUGIN_UNKNOWN.code,
				`This server has not reported ${file}. Plugins show up here after the server's next map change.`
			);
		}
		if (isOff !== on) {
			return;
		}
		if (!(on || doc.off.length < PLUGIN_REPORT_MAX)) {
			throw badRequest(`At most ${PLUGIN_REPORT_MAX} plugins can be off.`);
		}
		await ServerPluginsModel.updateOne(
			{ _id: doc._id },
			{
				...(on ? { $pull: { off: file } } : { $addToSet: { off: file } }),
				$inc: { revision: 1 },
				$set: { offChangedAt: now },
			},
			{ session }
		);
		await log(
			`switched plugin ${file} ${on ? "on" : "off"} on ${connectTarget(server)} (${server._id}); applies at the next map change`,
			session
		);
	});
	return serverPlugins(id);
}
