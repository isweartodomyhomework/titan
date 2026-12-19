// Manage the machines the game servers run on, through the panel that runs
// each one (./hosts/targets): status and resource use, console, power, and
// backups. Files: ./hosts/files. Every change writes a staff log row; a server
// whose changes are not switched on is read only.
import {
	type HostBackup,
	type HostBackupList,
	type HostBackupStatus,
	type HostConsole,
	type HostStatus,
	hostCommandProblem,
	isStoppingAction,
	POWER_LABELS,
	POWER_REASON_MIN,
	type PowerAction,
	type PowerState,
	type ServerHost,
	type ServerHostList,
} from "@hype/contracts/staff-server-hosts";
import { GameServerModel, type mongoose } from "@hype/db";

import { badRequest, HttpError, notFound } from "../../lib/errors";
import { byPlace, STAFF_PLACE_FIELDS, staffPlace } from "./format";
import { hostCall } from "./hosts/client";
import {
	agentsByServer,
	type Env,
	type HostTarget,
	resolveTarget,
} from "./hosts/targets";
import { getLivePings } from "./live";
import { liveHostnames } from "./live-names";

/** Writes the staff log row of a change. */
export type LogHost = (action: string) => Promise<unknown>;

export const HOST_NOT_CONNECTED = {
	code: "HOST_NOT_CONNECTED",
	description: "No panel manages this server's machine yet",
	status: 409,
};
export const HOST_READ_ONLY = {
	code: "HOST_READ_ONLY",
	description: "Changes to this server's machine are switched off",
	status: 409,
};
export const PLAYERS_ONLINE = {
	code: "PLAYERS_ONLINE",
	description: "Players are on the server: stopping needs `force` and a reason",
	status: 409,
};

const env = (): Env => process.env;

interface ServerRow {
	_id: mongoose.Types.ObjectId;
	address: string;
	alchemyId?: string | null;
	alias?: string | null;
	countryId?: string | null;
	flagId?: string | null;
	region?: string | null;
}

const FIELDS = `${STAFF_PLACE_FIELDS} alchemyId`;

function toHost(
	server: ServerRow,
	agents = agentsByServer(env()),
	hostname?: string
): ServerHost {
	const { kind, problem, target } = resolveTarget(server, env(), agents);
	return {
		...staffPlace(server, hostname),
		id: String(server._id),
		kind,
		problem,
		writes: target?.writes ?? false,
	};
}

export async function listHosts(): Promise<ServerHostList> {
	const [servers, names] = await Promise.all([
		GameServerModel.find({}).select(FIELDS).lean<ServerRow[]>(),
		liveHostnames(),
	]);
	const agents = agentsByServer(env());
	return {
		items: servers
			.map((server) => toHost(server, agents, names.get(String(server._id))))
			.sort(byPlace),
	};
}

export interface Managed {
	host: ServerHost;
	serverId: mongoose.Types.ObjectId;
	target: HostTarget;
}

/** The server and its panel; 404 / 409 in words when it cannot be managed. */
export async function managed(id: string, write = false): Promise<Managed> {
	const server = await GameServerModel.findById(id)
		.select(FIELDS)
		.lean<ServerRow>();
	if (!server) {
		throw notFound("Server not found");
	}
	const { problem, target } = resolveTarget(server, env());
	const host = toHost(server);
	if (!target) {
		throw new HttpError(
			409,
			HOST_NOT_CONNECTED.code,
			problem ?? HOST_NOT_CONNECTED.description
		);
	}
	if (write && !target.writes) {
		throw new HttpError(
			409,
			HOST_READ_ONLY.code,
			"Changes to this server's machine are switched off. It can be read, not changed."
		);
	}
	return { host, serverId: server._id, target };
}

interface PanelStats {
	state: PowerState | null;
	stats: {
		cpuPercent: number;
		diskTotalBytes: number;
		diskUsedBytes: number;
		memoryBytes: number;
		memoryLimitBytes: number;
		players?: { max: number; online: number } | null;
		uptimeSeconds: number;
	} | null;
}

/** Players on now: the panel's count, else the server's last heartbeat. */
async function playersOn(
	serverId: mongoose.Types.ObjectId,
	panel: PanelStats["stats"]
): Promise<number | null> {
	if (typeof panel?.players?.online === "number") {
		return panel.players.online;
	}
	const [live] = await getLivePings(Date.now(), [serverId]);
	return live ? live.players : null;
}

export async function hostStatus(id: string): Promise<HostStatus> {
	const { host, serverId, target } = await managed(id);
	const { state, stats } = await hostCall<PanelStats>(target, "GET", "/stats");
	return {
		host,
		playersOnline: await playersOn(serverId, stats),
		state: state ?? null,
		stats: stats
			? {
					cpuPercent: stats.cpuPercent,
					diskTotalBytes: stats.diskTotalBytes,
					diskUsedBytes: stats.diskUsedBytes,
					memoryBytes: stats.memoryBytes,
					memoryLimitBytes: stats.memoryLimitBytes,
					uptimeSeconds: stats.uptimeSeconds,
				}
			: null,
	};
}

export async function hostConsole(
	id: string,
	lines: number
): Promise<HostConsole> {
	const { target } = await managed(id);
	const answer = await hostCall<{ lines?: unknown }>(
		target,
		"GET",
		"/console",
		{
			query: { lines },
		}
	);
	const all = Array.isArray(answer.lines) ? answer.lines : [];
	return {
		lines: all.filter((line): line is string => typeof line === "string"),
	};
}

export async function sendCommand(
	id: string,
	command: string,
	log: LogHost
): Promise<void> {
	const problem = hostCommandProblem(command);
	if (problem) {
		throw badRequest(problem);
	}
	const { host, target } = await managed(id, true);
	const text = command.trim();
	await hostCall(target, "POST", "/command", { json: { command: text } });
	await log(`sent "${text}" to the console of ${host.name}`);
}

export async function setPower(
	id: string,
	input: { action: PowerAction; force: boolean; reason: string },
	log: LogHost
): Promise<void> {
	const { host, serverId, target } = await managed(id, true);
	const reason = input.reason.trim();
	if (isStoppingAction(input.action)) {
		const { stats } = await hostCall<PanelStats>(target, "GET", "/stats");
		const players = (await playersOn(serverId, stats)) ?? 0;
		if (players > 0 && !(input.force && reason.length >= POWER_REASON_MIN)) {
			throw new HttpError(
				409,
				PLAYERS_ONLINE.code,
				`${players} ${players === 1 ? "player is" : "players are"} on ${host.name}. Give a reason to do it anyway.`
			);
		}
	}
	await hostCall(target, "POST", "/power", { json: { action: input.action } });
	const why = reason ? ` (reason: ${reason})` : "";
	await log(`${POWER_LABELS[input.action].toLowerCase()}: ${host.name}${why}`);
}

/* --------------------------------- Backups -------------------------------- */

interface PanelBackup {
	createdAt?: number | string | null;
	id: string;
	name?: string;
	sizeBytes?: number;
	status?: string;
}

const BACKUP_STATUSES = new Set<HostBackupStatus>([
	"creating",
	"failed",
	"fetching",
	"ready",
	"restoring",
	"uploading",
]);

function isoTime(value: number | string | null | undefined): string | null {
	if (value === null || value === undefined || value === "") {
		return null;
	}
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const toBackup = (b: PanelBackup): HostBackup => ({
	createdAt: isoTime(b.createdAt),
	id: String(b.id),
	name: b.name ?? "",
	sizeBytes: b.sizeBytes ?? 0,
	status: BACKUP_STATUSES.has(b.status as HostBackupStatus)
		? (b.status as HostBackupStatus)
		: "failed",
});

export async function listBackups(id: string): Promise<HostBackupList> {
	const { target } = await managed(id);
	const answer = await hostCall<{ backups?: PanelBackup[] }>(
		target,
		"GET",
		"/backups"
	);
	return { items: (answer.backups ?? []).map(toBackup) };
}

export async function createBackup(
	id: string,
	name: string,
	log: LogHost
): Promise<HostBackup> {
	const { host, target } = await managed(id, true);
	const made = await hostCall<PanelBackup>(target, "POST", "/backups", {
		json: { name },
	});
	await log(`started backup "${name}" of ${host.name}`);
	return toBackup(made);
}

const BACKUP_ID_RE = /^[A-Za-z0-9_.-]{1,80}$/;

export async function changeBackup(
	id: string,
	backupId: string,
	action: "delete" | "restore",
	log: LogHost
): Promise<void> {
	if (!BACKUP_ID_RE.test(backupId)) {
		throw badRequest("Not a backup id");
	}
	const { host, target } = await managed(id, true);
	const path = `/backups/${encodeURIComponent(backupId)}`;
	if (action === "restore") {
		await hostCall(target, "POST", `${path}/restore`);
	} else {
		await hostCall(target, "DELETE", path);
	}
	await log(
		`${action === "restore" ? "restored" : "deleted"} backup ${backupId} of ${host.name}`
	);
}
