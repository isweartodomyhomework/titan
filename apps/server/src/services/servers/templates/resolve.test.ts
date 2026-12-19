// The rules of a server template (titantf/titan#690): its pool wins over the
// server's own, its off plugins join the server's switches, and the game
// reads per map only what a mode pack or a map line says about plugins.
import { describe, expect, test } from "bun:test";
import type { ResolvedValue } from "@hype/contracts/staff-server-configs";

import { currentConfigs, poolOf, templateOff, wantedOff } from "./resolve";

const REF = { id: "0123456789abcdef01234567", name: "MvM", revision: 4 };

describe("poolOf", () => {
	test("the template's pool wins over the server's own", () => {
		expect(poolOf("own", { plugins: [], poolId: "tpl" })).toBe("tpl");
	});

	test("a template without a pool, or no template, keeps the server's own", () => {
		expect(poolOf("own", { plugins: [], poolId: null })).toBe("own");
		expect(poolOf("own", null)).toBe("own");
		expect(poolOf(null, null)).toBeNull();
		expect(poolOf(undefined, undefined)).toBeNull();
	});
});

describe("templateOff", () => {
	test("files of the entries that are off, each once", () => {
		expect(
			templateOff([
				{ name: "funcommands", on: false },
				{ name: "rtd", on: true },
				{ name: "FUNCOMMANDS", on: false },
				{ name: "admin/basebans", on: false },
			])
		).toEqual(["funcommands.smx", "admin/basebans.smx"]);
	});

	test("never a core plugin, never a file below disabled/", () => {
		expect(
			templateOff([
				{ name: "titan-api", on: false },
				{ name: "Titan-Server", on: false },
				{ name: "disabled/prophunt/prophunt", on: false },
				{ name: "Disabled/goomba", on: false },
			])
		).toEqual([]);
	});
});

describe("wantedOff", () => {
	test("the server's switches united with the template's", () => {
		expect(
			wantedOff(
				["x.smx", "funcommands.smx"],
				[
					{ name: "FunCommands", on: false },
					{ name: "nextmap", on: false },
					{ name: "x", on: true },
				]
			)
		).toEqual(["x.smx", "funcommands.smx", "nextmap.smx"]);
	});

	test("no template: the server's own switches, without core plugins", () => {
		expect(wantedOff(["titan-api.smx", "x.smx"], null)).toEqual(["x.smx"]);
		expect(wantedOff([], [])).toEqual([]);
	});
});

describe("currentConfigs", () => {
	const value = (
		from: ResolvedValue["from"],
		name: string,
		v: string
	): ResolvedValue => ({ from, name, replaced: [], value: v });

	test("every setting; plugins only from a mode pack or a map line", () => {
		expect(
			currentConfigs(
				{
					plugins: [
						value("all", "disabled/rtd", "on"),
						value("template", "nextmap", "off"),
						value("pack", "disabled/goomba", "on"),
						value("server", "funcommands", "off"),
						value("map", "disabled/vsh", "off"),
					],
					settings: [
						value("all", "mp_timelimit", "60"),
						value("template", "sv_gravity", "800"),
						value("map", "tf_bot_quota", ""),
					],
				},
				REF
			)
		).toEqual({
			plugins: [
				{ name: "disabled/goomba", on: true },
				{ name: "disabled/vsh", on: false },
			],
			settings: [
				{ name: "mp_timelimit", value: "60" },
				{ name: "sv_gravity", value: "800" },
				{ name: "tf_bot_quota", value: "" },
			],
			template: REF,
		});
	});

	test("nothing set and no template", () => {
		expect(currentConfigs({ plugins: [], settings: [] }, null)).toEqual({
			plugins: [],
			settings: [],
			template: null,
		});
	});
});
