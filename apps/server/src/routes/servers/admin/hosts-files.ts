// The files of a game server's machine (titantf/titan#666, ./hosts): list,
// open, save, make a folder, move, delete, upload and download. Admins only;
// every change writes a staff log row. Files that hold keys or passwords are
// never listed, opened, changed or sent (isHiddenHostPath).
import {
	HOST_EDIT_MAX_BYTES,
	HOST_PATH_MAX,
	HOST_UPLOAD_MAX_BYTES,
	HOST_FEATURE_ROLES as ROLE,
} from "@hype/contracts/staff-server-hosts";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	badRequest,
	rateLimit,
	requireRole,
	validate,
} from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import {
	deletePaths,
	downloadFile,
	FILE_TOO_BIG,
	listFiles,
	makeFolder,
	readFile,
	renamePath,
	uploadFiles,
	writeFile,
} from "../../../services/servers/hosts/files";
import { logAs, PANEL_ERRORS, WRITE_ERRORS } from "./hosts";
import { idParam } from "./shared";
import { okResponse } from "./staff-content";

const HIDDEN_PATH = {
	code: "HIDDEN_PATH",
	description: "The file holds keys or passwords",
	status: 403,
};
const path = z.string().max(HOST_PATH_MAX);
const pathQuery = z.object({ path: path.default("") });
const FILE_NAME_RE = /[^\w.-]+/g;

const entryResponse = z.object({
	editable: z.boolean(),
	modifiedAt: z.string().nullable(),
	name: z.string(),
	path: z.string(),
	size: z.number(),
	type: z.enum(["directory", "file", "symlink"]),
});

export const hostFileRoutes = new Hono<AppEnv>()
	.get(
		"/hosts/:id/files",
		describe({
			errors: [...PANEL_ERRORS, HIDDEN_PATH],
			response: z.object({
				entries: z.array(entryResponse),
				hidden: z.number().int(),
				path: z.string(),
			}),
			summary: "The files in a folder of a server (`path` from its data root)",
		}),
		requireRole(ROLE.files),
		validate("param", idParam),
		validate("query", pathQuery),
		async (c) =>
			c.json(
				await listFiles(c.req.valid("param").id, c.req.valid("query").path)
			)
	)
	.get(
		"/hosts/:id/files/content",
		describe({
			errors: [...PANEL_ERRORS, HIDDEN_PATH, FILE_TOO_BIG],
			response: z.object({
				content: z.string(),
				path: z.string(),
				size: z.number(),
			}),
			summary: "Open a text file of a server",
		}),
		requireRole(ROLE.files),
		validate("param", idParam),
		validate("query", z.object({ path })),
		async (c) =>
			c.json(await readFile(c.req.valid("param").id, c.req.valid("query").path))
	)
	.put(
		"/hosts/:id/files/content",
		describe({
			errors: [...WRITE_ERRORS, HIDDEN_PATH, FILE_TOO_BIG],
			response: okResponse,
			summary: "Save a text file of a server",
		}),
		requireRole(ROLE.fileWrite),
		rateLimit({ key: "servers.hosts-files", max: 60, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({ content: z.string().max(HOST_EDIT_MAX_BYTES), path })
		),
		async (c) => {
			const { content, path: file } = c.req.valid("json");
			await writeFile(c.req.valid("param").id, file, content, logAs(c));
			return c.json({ ok: true as const });
		}
	)
	.post(
		"/hosts/:id/files/folder",
		describe({
			errors: [...WRITE_ERRORS, HIDDEN_PATH],
			response: okResponse,
			summary: "Make a folder on a server",
		}),
		requireRole(ROLE.fileWrite),
		rateLimit({ key: "servers.hosts-files", max: 60, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ path })),
		async (c) => {
			await makeFolder(
				c.req.valid("param").id,
				c.req.valid("json").path,
				logAs(c)
			);
			return c.json({ ok: true as const });
		}
	)
	.post(
		"/hosts/:id/files/move",
		describe({
			errors: [...WRITE_ERRORS, HIDDEN_PATH],
			response: okResponse,
			summary: "Rename or move a file or folder on a server",
		}),
		requireRole(ROLE.fileWrite),
		rateLimit({ key: "servers.hosts-files", max: 60, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ from: path, to: path })),
		async (c) => {
			await renamePath(c.req.valid("param").id, c.req.valid("json"), logAs(c));
			return c.json({ ok: true as const });
		}
	)
	.post(
		"/hosts/:id/files/delete",
		describe({
			errors: [...WRITE_ERRORS, HIDDEN_PATH],
			response: okResponse,
			summary: "Delete files or folders on a server",
		}),
		requireRole(ROLE.fileWrite),
		rateLimit({ key: "servers.hosts-files", max: 60, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ paths: z.array(path).min(1).max(50) })),
		async (c) => {
			await deletePaths(
				c.req.valid("param").id,
				c.req.valid("json").paths,
				logAs(c)
			);
			return c.json({ ok: true as const });
		}
	)
	.post(
		"/hosts/:id/files/upload",
		describe({
			errors: [...WRITE_ERRORS, HIDDEN_PATH, FILE_TOO_BIG],
			request: z.object({
				files: z
					.string()
					.describe(
						`One or more files (form field "files"), up to ${HOST_UPLOAD_MAX_BYTES / 1024} KB together`
					),
			}),
			response: z.object({
				ok: z.literal(true),
				uploaded: z.array(z.string()),
			}),
			status: 201,
			summary: "Upload files to a folder of a server",
		}),
		requireRole(ROLE.fileWrite),
		rateLimit({ key: "servers.hosts-files", max: 60, windowMs: 60_000 }),
		idempotent(),
		validate("param", idParam),
		validate("query", pathQuery),
		async (c) => {
			const body = await c.req.parseBody({ all: true });
			const raw = body.files;
			const files = (Array.isArray(raw) ? raw : [raw]).filter(
				(file): file is File => file instanceof File
			);
			if (files.length === 0) {
				throw badRequest('Send the files as the form field "files".');
			}
			const uploaded = await uploadFiles(
				c.req.valid("param").id,
				c.req.valid("query").path,
				files,
				logAs(c)
			);
			return c.json({ ok: true as const, uploaded }, 201);
		}
	)
	.get(
		"/hosts/:id/files/download",
		describe({
			contentType: "application/octet-stream",
			description: "Sent as a file download (Content-Disposition: attachment).",
			errors: [...PANEL_ERRORS, HIDDEN_PATH],
			summary: "Download a file of a server",
		}),
		requireRole(ROLE.files),
		rateLimit({ key: "servers.hosts-download", max: 30, windowMs: 60_000 }),
		validate("param", idParam),
		validate("query", z.object({ path })),
		async (c) => {
			const { name, res } = await downloadFile(
				c.req.valid("param").id,
				c.req.valid("query").path,
				c.req.raw.signal
			);
			const safe = name.replace(FILE_NAME_RE, "_") || "file";
			const headers: Record<string, string> = {
				"Cache-Control": "no-store",
				"Content-Disposition": `attachment; filename="${safe}"`,
				"Content-Type": "application/octet-stream",
				"X-Content-Type-Options": "nosniff",
			};
			const size = res.headers.get("content-length");
			if (size) {
				headers["Content-Length"] = size;
			}
			return new Response(res.body, { headers, status: 200 });
		}
	);
