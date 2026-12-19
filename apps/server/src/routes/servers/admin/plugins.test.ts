// The plugins screen's staff API (titantf/titan#690): mods look, admins
// switch; a switch writes the list the server reads, refuses core plugins and
// plugins the server never reported, and leaves a staff log row.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import type {
	PluginServerList,
	ServerPluginList,
} from "@hype/contracts/staff-server-plugins";

import {
	buildApp,
	connect,
	db,
	disconnect,
	errorCode,
	freshData,
	logMessages,
	send,
} from "./maps-commands.testing";

const { GameServerModel, ServerPluginsModel } = db;
const { recordPluginReport, wantedPlugins } = await import(
	"../../../services/servers/plugins"
);

const admin = buildApp("admin");
const mod = buildApp("mod");
const BASE = "/admin/plugins";

beforeAll(connect, 60_000);
beforeEach(freshData);
afterAll(disconnect);

const plugin = (file: string, status: "running" | "failed" = "running") => ({
	error: status === "failed" ? "Could not load" : "",
	file,
	name: file.replace(".smx", ""),
	status,
	version: "1.0",
});

async function reportedServer() {
	const server = await GameServerModel.create({
		address: "203.0.113.7:27015",
		region: "SEA",
	});
	await recordPluginReport(server._id, [
		plugin("titan-api.smx"),
		plugin("titan-server.smx"),
		plugin("funcommands.smx"),
		plugin("disabled/map-only.smx"),
		plugin("broken.smx", "failed"),
	]);
	return server;
}

const switchOf = (id: string, file: string, on: boolean, as = admin) =>
	send(as, "POST", `${BASE}/${id}/switch`, { file, on });

describe("reading", () => {
	test("mods see every server; one that never reported is empty", async () => {
		const reported = await reportedServer();
		const quiet = await GameServerModel.create({
			address: "203.0.113.8:27015",
			region: "EU",
		});
		const res = await mod.request(BASE);
		expect(res.status).toBe(200);
		const list = (await res.json()) as PluginServerList;
		const byId = new Map(list.items.map((item) => [item.id, item]));
		expect(byId.get(String(reported._id))).toMatchObject({
			counts: { disabled: 0, failed: 1, running: 4 },
			name: "203.0.113.7:27015",
			offCount: 0,
			revision: 0,
		});
		expect(byId.get(String(quiet._id))).toMatchObject({
			reportedAt: null,
			revision: 0,
		});
		const one = await mod.request(`${BASE}/${quiet._id}`);
		expect(((await one.json()) as ServerPluginList).plugins).toEqual([]);
	});

	test("an unknown server is a 404", async () => {
		const res = await mod.request(
			`${BASE}/${new db.mongoose.Types.ObjectId()}`
		);
		expect(res.status).toBe(404);
	});
});

describe("switching", () => {
	test("mods cannot switch", async () => {
		const server = await reportedServer();
		const res = await switchOf(
			String(server._id),
			"funcommands.smx",
			false,
			mod
		);
		expect(res.status).toBe(403);
		expect((await wantedPlugins(server._id)).off).toEqual([]);
	});

	test("an admin's switch writes the list the server reads, and the staff log", async () => {
		const server = await reportedServer();
		const id = String(server._id);
		const res = await switchOf(id, "funcommands.smx", false);
		expect(res.status).toBe(200);
		const body = (await res.json()) as ServerPluginList;
		expect(
			body.plugins.find((p) => p.file === "funcommands.smx")
		).toMatchObject({ pending: true, wantedOff: true });
		expect(await wantedPlugins(server._id)).toEqual({
			off: ["funcommands.smx"],
			revision: 1,
			template: null,
		});
		const log = await logMessages();
		expect(log.at(-1)).toContain("switched plugin funcommands.smx off");

		expect((await switchOf(id, "funcommands.smx", true)).status).toBe(200);
		expect(await wantedPlugins(server._id)).toEqual({
			off: [],
			revision: 2,
			template: null,
		});
		expect((await logMessages()).at(-1)).toContain(
			"switched plugin funcommands.smx on"
		);
	});

	test("core plugins are refused, in any case", async () => {
		const server = await reportedServer();
		const codes = await Promise.all(
			["titan-api.smx", "titan-server.smx", "TITAN-API.smx"].map(
				async (file) => {
					const res = await switchOf(String(server._id), file, false);
					return [res.status, await errorCode(res)];
				}
			)
		);
		expect(codes).toEqual([
			[409, "PLUGIN_CORE"],
			[409, "PLUGIN_CORE"],
			[409, "PLUGIN_CORE"],
		]);
		expect(await ServerPluginsModel.findOne({ off: { $ne: [] } })).toBeNull();
	});

	test("a plugin a map config loads from plugins/disabled/ has no switch", async () => {
		const server = await reportedServer();
		const res = await switchOf(
			String(server._id),
			"disabled/map-only.smx",
			false
		);
		expect(res.status).toBe(409);
		expect(await errorCode(res)).toBe("PLUGIN_LOCKED");
	});

	test("only reported plugins, and only real plugin files", async () => {
		const server = await reportedServer();
		const id = String(server._id);
		const unknown = await switchOf(id, "never-seen.smx", false);
		expect(unknown.status).toBe(404);
		expect(await errorCode(unknown)).toBe("PLUGIN_UNKNOWN");
		expect((await switchOf(id, "../../cfg/server.cfg", false)).status).toBe(
			400
		);
		const quiet = await GameServerModel.create({
			address: "203.0.113.9:27015",
			region: "SEA",
		});
		expect(
			(await switchOf(String(quiet._id), "funcommands.smx", false)).status
		).toBe(404);
	});

	test("a failed plugin can be switched off too", async () => {
		const server = await reportedServer();
		const res = await switchOf(String(server._id), "broken.smx", false);
		expect(res.status).toBe(200);
		expect((await wantedPlugins(server._id)).off).toEqual(["broken.smx"]);
	});
});
