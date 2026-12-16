import { describe, expect, test } from "bun:test";

import { makeMdl, makeSmx, makeVpk } from "./source-fixtures";
import {
	parseMdlReferences,
	parsePcfReferences,
	parseVmtReferences,
	parseVpkDirectory,
	readSmxStrings,
} from "./source-formats";

describe("parseVpkDirectory", () => {
	for (const version of [1, 2] as const) {
		test(`lists version ${version} entries, past their preload bytes`, () => {
			expect(
				parseVpkDirectory(
					makeVpk(
						[
							["wav", "sound/ui", "duel", 5],
							["txt", " ", "readme"],
							[" ", "scripts", "LICENSE"],
						],
						version
					)
				)
			).toEqual(["sound/ui/duel.wav", "readme.txt", "scripts/LICENSE"]);
		});
	}
	test("refuses other files and a truncated listing", () => {
		expect(() => parseVpkDirectory(Buffer.alloc(40))).toThrow("not a VPK");
		const vpk = makeVpk([["wav", "sound", "a"]]);
		expect(() => parseVpkDirectory(vpk.subarray(0, 34))).toThrow();
	});
});

describe("parseMdlReferences", () => {
	test("gives every $cdmaterials folder as a candidate, and the includes", () => {
		expect(
			parseMdlReferences(
				makeMdl(
					["Body", "..\\shared\\eye"],
					["models\\boss\\", "models/player/"],
					["models/boss/anims.mdl"]
				)
			)
		).toEqual({
			includes: ["models/boss/anims.mdl"],
			textures: [
				["materials/models/boss/Body.vmt", "materials/models/player/Body.vmt"],
				["materials/models/shared/eye.vmt", "materials/models/shared/eye.vmt"],
			],
		});
	});
	test("refuses a file that is no model", () => {
		expect(() => parseMdlReferences(Buffer.alloc(400))).toThrow("studio model");
	});
});

describe("parseVmtReferences", () => {
	test("finds textures, not numbers, cubemaps or comments", () => {
		expect(
			parseVmtReferences(`"VertexLitGeneric"
{
	"$baseTexture" "models\\boss\\Body"
	$bumpmap models/boss/body_n.vtf
	// "$detail" "models/boss/old"
	"$envmap" "env_cubemap"
	"$phong" "1"
	"360?$lightwarptexture" "materials/models/boss/warp"
	"$rimmask" "1"
}`)
		).toEqual([
			"materials/models/boss/Body.vtf",
			"materials/models/boss/body_n.vtf",
			"materials/models/boss/warp.vtf",
		]);
	});
	test("reads one-line materials and the base of a patch", () => {
		expect(
			parseVmtReferences('UnlitGeneric {$basetexture "a/b" $envmap c/d}')
		).toEqual(["materials/a/b.vtf", "materials/c/d.vtf"]);
		expect(
			parseVmtReferences(
				'patch { include "materials/a/base.vmt" insert { $basetexture "a/blue" } }'
			)
		).toEqual(["materials/a/base.vmt", "materials/a/blue.vtf"]);
	});
});

test("parsePcfReferences finds the materials between binary data", () => {
	const pcf = Buffer.from(
		"<!-- dmx -->\n\0\u0001material\0effects\\glow.vmt\0\u0002snow.vmt\0radius\0",
		"latin1"
	);
	expect(parsePcfReferences(pcf)).toEqual([
		"materials/effects/glow.vmt",
		"materials/snow.vmt",
	]);
});

describe("readSmxStrings", () => {
	test("reads compressed and plain plugins", () => {
		for (const compression of [0, 1] as const) {
			expect(
				readSmxStrings(makeSmx(["boss/a.wav", "", "sm_x"], compression))
			).toEqual(["boss/a.wav", "sm_x"]);
		}
	});
	test("refuses other files", () => {
		expect(() => readSmxStrings(Buffer.alloc(64))).toThrow("not an SMX");
	});
});
