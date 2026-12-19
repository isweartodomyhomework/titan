// The plugins page: which plugins a chip and a search keep, the chip counts,
// and the words for a switch the server has not applied yet.
import { describe, expect, test } from "bun:test";

import type { ServerPlugin } from "@hype/contracts/staff-server-plugins";

import {
	pendingNote,
	pluginFilterOptions,
	pluginMatches,
	pluginState,
	pluginTitle,
} from "./plugin-model";

const plugin = (file: string, patch: Partial<ServerPlugin> = {}) =>
	({
		core: false,
		error: "",
		file,
		fromTemplate: false,
		name: "",
		pending: false,
		status: "running",
		switchable: true,
		version: "1.0",
		wantedOff: false,
		...patch,
	}) satisfies ServerPlugin;

const PLUGINS = [
	plugin("titan-api.smx", { core: true, name: "Titan API", switchable: false }),
	plugin("funcommands.smx", { name: "Fun Commands" }),
	plugin("broken.smx", { error: "Native missing", status: "failed" }),
	plugin("rtd.smx", { pending: true, wantedOff: true }),
	plugin("old.smx", { status: "disabled", wantedOff: true }),
	plugin("gone.smx", { status: null, wantedOff: true }),
];

const keep = (filter: Parameters<typeof pluginMatches>[1], search = "") =>
	PLUGINS.filter((p) => pluginMatches(p, filter, search)).map((p) => p.file);

describe("filters", () => {
	test("each chip keeps its plugins", () => {
		expect(keep("all")).toHaveLength(PLUGINS.length);
		expect(keep("running")).toEqual([
			"titan-api.smx",
			"funcommands.smx",
			"rtd.smx",
		]);
		expect(keep("failed")).toEqual(["broken.smx"]);
		expect(keep("off")).toEqual(["rtd.smx", "old.smx", "gone.smx"]);
		expect(keep("waiting")).toEqual(["rtd.smx"]);
	});

	test("search looks at the file and the name, in any case", () => {
		expect(keep("all", "FUN")).toEqual(["funcommands.smx"]);
		expect(keep("all", " titan api ")).toEqual(["titan-api.smx"]);
		expect(keep("failed", "fun")).toEqual([]);
	});

	test("chips count their plugins and leave out the empty ones", () => {
		const options = pluginFilterOptions([plugin("a.smx"), plugin("b.smx")]);
		expect(options.map((o) => [o.value, o.count])).toEqual([
			["all", 2],
			["running", 2],
		]);
	});
});

describe("words", () => {
	test("the pill follows the last report", () => {
		expect(pluginState(PLUGINS[1] as ServerPlugin).tone).toBe("good");
		expect(pluginState(PLUGINS[2] as ServerPlugin)).toEqual({
			label: "Failed to load",
			tone: "bad",
		});
		expect(pluginState(PLUGINS[5] as ServerPlugin).label).toBe(
			"Not in the last report"
		);
	});

	test("a switch not applied yet says when it will be", () => {
		expect(pendingNote(PLUGINS[3] as ServerPlugin)).toBe(
			"Goes off at the next map change"
		);
		expect(
			pendingNote(plugin("x.smx", { pending: true, status: "disabled" }))
		).toBe("Comes back on at the next map change");
		expect(pendingNote(PLUGINS[1] as ServerPlugin)).toBeNull();
	});

	test("a plugin without a name goes by its file", () => {
		expect(pluginTitle(PLUGINS[2] as ServerPlugin)).toBe("broken.smx");
		expect(pluginTitle(PLUGINS[1] as ServerPlugin)).toBe("Fun Commands");
	});
});
