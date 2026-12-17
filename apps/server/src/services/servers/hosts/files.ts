// The files of a game server's machine, through its panel (../hosts.ts).
// Paths are relative to the server's data root (`""`). Files that hold keys or
// passwords (`isHiddenHostPath`) are never listed, opened, changed or sent.
import {
	baseName,
	cleanHostPath,
	HOST_EDIT_MAX_BYTES,
	HOST_UPLOAD_MAX_BYTES,
	type HostFileContent,
	type HostFileEntry,
	type HostFileList,
	type HostFileType,
	isHiddenHostPath,
	parentPath,
} from "@hype/contracts/staff-server-hosts";

import { badRequest, HttpError } from "../../../lib/errors";
import { type LogHost, managed } from "../hosts";
import { hostCall } from "./client";

export const FILE_TOO_BIG = {
	code: "FILE_TOO_BIG",
	description: "The file is too big for this",
	status: 413,
};

/** A clean path that is not hidden; `top` allows the data root itself. */
export function hostPath(raw: string, top = false): string {
	const path = cleanHostPath(raw);
	if (path === null) {
		throw badRequest("Not a path inside the server's folder");
	}
	if (path === "" && !top) {
		throw badRequest("Pick a file or folder, not the server's folder itself");
	}
	if (isHiddenHostPath(path)) {
		throw new HttpError(
			403,
			"HIDDEN_PATH",
			"This file holds keys or passwords and cannot be used here"
		);
	}
	return path;
}

interface PanelEntry {
	editable?: boolean;
	modifiedAt?: number | null;
	name?: string;
	path?: string;
	size?: number;
	type?: string;
}

const TYPES = new Set<HostFileType>(["directory", "file", "symlink"]);
/** Below this a time is in seconds, not milliseconds. */
const SECONDS_BELOW = 100_000_000_000;

function modified(value: number | null | undefined): string | null {
	if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
		return null;
	}
	return new Date(value < SECONDS_BELOW ? value * 1000 : value).toISOString();
}

function toEntry(dir: string, raw: PanelEntry): HostFileEntry | null {
	const name = baseName(raw.name ?? raw.path ?? "");
	const path = cleanHostPath(dir ? `${dir}/${name}` : name);
	if (!(name && path) || isHiddenHostPath(path)) {
		return null;
	}
	return {
		editable: raw.editable === true,
		modifiedAt: modified(raw.modifiedAt),
		name,
		path,
		size: raw.size ?? 0,
		type: TYPES.has(raw.type as HostFileType)
			? (raw.type as HostFileType)
			: "file",
	};
}

const byFolderThenName = (a: HostFileEntry, b: HostFileEntry) =>
	Number(b.type === "directory") - Number(a.type === "directory") ||
	a.name.localeCompare(b.name);

export async function listFiles(
	id: string,
	raw: string
): Promise<HostFileList> {
	const path = hostPath(raw, true);
	const { target } = await managed(id);
	const answer = await hostCall<{ entries?: PanelEntry[] }>(
		target,
		"GET",
		"/files",
		{ query: { path } }
	);
	const all = answer.entries ?? [];
	const entries = all
		.map((entry) => toEntry(path, entry))
		.filter((entry): entry is HostFileEntry => entry !== null)
		.sort(byFolderThenName);
	return { entries, hidden: all.length - entries.length, path };
}

/** The file's entry in its folder; 404 when it is not there. */
async function entryOf(id: string, path: string): Promise<HostFileEntry> {
	const list = await listFiles(id, parentPath(path));
	const entry = list.entries.find((e) => e.path === path);
	if (!entry) {
		throw new HttpError(404, "HOST_NOT_FOUND", "No such file on the server");
	}
	return entry;
}

export async function readFile(
	id: string,
	raw: string
): Promise<HostFileContent> {
	const path = hostPath(raw);
	const entry = await entryOf(id, path);
	if (entry.type === "directory" || !entry.editable) {
		throw badRequest("This file is not text. Download it instead.");
	}
	if (entry.size > HOST_EDIT_MAX_BYTES) {
		throw new HttpError(
			413,
			FILE_TOO_BIG.code,
			"This file is too big to open here. Download it instead."
		);
	}
	const { target } = await managed(id);
	const answer = await hostCall<{ content?: unknown; size?: number }>(
		target,
		"GET",
		"/files/content",
		{ query: { path } }
	);
	const content = typeof answer.content === "string" ? answer.content : "";
	return { content, path, size: answer.size ?? entry.size };
}

export async function writeFile(
	id: string,
	raw: string,
	content: string,
	log: LogHost
): Promise<void> {
	const path = hostPath(raw);
	if (Buffer.byteLength(content) > HOST_EDIT_MAX_BYTES) {
		throw new HttpError(
			413,
			FILE_TOO_BIG.code,
			"This file is too big to save here"
		);
	}
	const { host, target } = await managed(id, true);
	await hostCall(target, "PUT", "/files/content", { json: { content, path } });
	await log(`edited ${path} on ${host.name}`);
}

export async function makeFolder(
	id: string,
	raw: string,
	log: LogHost
): Promise<void> {
	const path = hostPath(raw);
	const { host, target } = await managed(id, true);
	await hostCall(target, "POST", "/files/mkdir", { json: { path } });
	await log(`made folder ${path} on ${host.name}`);
}

export async function renamePath(
	id: string,
	input: { from: string; to: string },
	log: LogHost
): Promise<void> {
	const from = hostPath(input.from);
	const to = hostPath(input.to);
	const { host, target } = await managed(id, true);
	await hostCall(target, "POST", "/files/rename", { json: { from, to } });
	await log(`moved ${from} to ${to} on ${host.name}`);
}

export async function deletePaths(
	id: string,
	raw: string[],
	log: LogHost
): Promise<void> {
	const paths = [...new Set(raw.map((path) => hostPath(path)))];
	const { host, target } = await managed(id, true);
	await hostCall(target, "POST", "/files/delete", { json: { paths } });
	await log(`deleted ${paths.join(", ")} on ${host.name}`);
}

export async function uploadFiles(
	id: string,
	rawDir: string,
	files: File[],
	log: LogHost
): Promise<string[]> {
	const dir = hostPath(rawDir, true);
	if (files.length === 0) {
		throw badRequest("Pick a file to upload");
	}
	const total = files.reduce((sum, file) => sum + file.size, 0);
	if (total > HOST_UPLOAD_MAX_BYTES) {
		throw new HttpError(
			413,
			FILE_TOO_BIG.code,
			"These files are too big to upload here"
		);
	}
	const form = new FormData();
	const names: string[] = [];
	for (const file of files) {
		const name = hostPath(dir ? `${dir}/${baseName(file.name)}` : file.name);
		names.push(name);
		form.append("files", file, baseName(name));
	}
	const { host, target } = await managed(id, true);
	await hostCall(target, "POST", "/files/upload", {
		body: form,
		query: { path: dir },
	});
	await log(`uploaded ${names.join(", ")} to ${host.name}`);
	return names;
}

/** The panel's answer for a file download, streamed on to the browser. */
export async function downloadFile(
	id: string,
	raw: string,
	signal?: AbortSignal
): Promise<{ name: string; res: Response }> {
	const path = hostPath(raw);
	const { target } = await managed(id);
	const res = await hostCall<Response>(target, "GET", "/files/download", {
		query: { path },
		raw: true,
		signal,
	});
	return { name: baseName(path), res };
}
