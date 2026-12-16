import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { resolveAssets } from "./mode-assets";
import { createContentLookup } from "./scan";
import { makeMdl } from "./source-fixtures";

interface World {
	excluded?: string[];
	stock?: string[];
	tree: Record<string, Buffer | string>;
}

const roots: string[] = [];
afterAll(() =>
	Promise.all(roots.map((root) => rm(root, { force: true, recursive: true })))
);

async function resolve(refs: string[], { excluded, stock, tree }: World) {
	const root = await mkdtemp(join(tmpdir(), "mode-assets-"));
	roots.push(root);
	for (const [path, data] of Object.entries(tree)) {
		// biome-ignore lint/performance/noAwaitInLoops: small trees
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), data);
	}
	return resolveAssets(new Map(refs.map((ref) => [ref, "plugins/a.smx"])), {
		excluded: new Set(excluded),
		lookup: createContentLookup(root),
		read: (source) => readFile(join(root, source)),
		stock: new Set(stock),
	});
}

describe("resolveAssets", () => {
	test("follows a model to companions, materials, textures and includes", async () => {
		const result = await resolve(["models/boss/hale.mdl"], {
			tree: {
				"materials/models/boss/body.vmt":
					'VertexLitGeneric { $basetexture "models/boss/body" $bumpmap "models/boss/gone" }',
				"materials/models/boss/body.vtf": "",
				"materials/models/boss/unused.vtf": "",
				"models/boss/anims.mdl": makeMdl(),
				"models/boss/hale.dx90.vtx": "",
				"models/boss/hale.mdl": makeMdl(
					["body"],
					["models/other", "models/boss"],
					["models/boss/anims.mdl"]
				),
				"models/boss/hale.vvd": "",
			},
		});
		expect(result.files).toEqual([
			"materials/models/boss/body.vmt",
			"materials/models/boss/body.vtf",
			"models/boss/anims.mdl",
			"models/boss/hale.dx90.vtx",
			"models/boss/hale.mdl",
			"models/boss/hale.vvd",
		]);
		// Absent companions are normal; an absent texture is not.
		expect(result.missing).toEqual([
			{
				from: "materials/models/boss/body.vmt",
				path: "materials/models/boss/gone.vtf",
			},
		]);
	});

	test("leaves out stock files and other packs, whatever their case", async () => {
		const result = await resolve(
			["sound/UI/Duel.wav", "models/Robot/bot.mdl", "sound/own/a.wav"],
			{
				excluded: ["models/robot/bot.mdl"],
				stock: ["sound/ui/duel.wav"],
				tree: {
					"materials/robot/skin.vmt": "",
					"models/robot/bot.mdl": makeMdl(["skin"], ["robot"]),
					"sound/own/a.wav": "",
					"sound/ui/duel.wav": "",
				},
			}
		);
		// The other pack has the model but not its material, so that one goes in.
		expect(result.files).toEqual([
			"materials/robot/skin.vmt",
			"sound/own/a.wav",
		]);
		expect(result.excluded).toEqual(["models/robot/bot.mdl"]);
		expect(result.stock).toBe(1);
		expect(result.missing).toEqual([]);
	});

	test("keeps the name on disk and reports a different case", async () => {
		const result = await resolve(["sound/Boss/Intro.wav"], {
			tree: { "sound/boss/intro.wav": "" },
		});
		expect(result.files).toEqual(["sound/boss/intro.wav"]);
		expect(result.caseMismatches).toEqual([
			{
				file: "sound/boss/intro.wav",
				from: "plugins/a.smx",
				path: "sound/Boss/Intro.wav",
			},
		]);
	});

	test("takes the exact spelling when the tree holds two", async () => {
		const result = await resolve(["sound/boss/B.wav"], {
			tree: { "sound/boss/B.wav": "", "sound/boss/b.wav": "" },
		});
		expect(result.files).toEqual(["sound/boss/B.wav"]);
		expect(result.caseMismatches).toEqual([]);
	});

	test("expands wildcards and names without an extension", async () => {
		const tree = {
			"materials/boss/eye.vmt": "",
			"materials/boss/eye.vtf": "",
			"materials/boss/eyelid.vtf": "",
			"models/boss/gib1.mdl": makeMdl(),
			"models/boss/gib2.mdl": makeMdl(),
			"models/boss/gib2.vvd": "",
			"models/boss/giblet.mdl": makeMdl(),
			"sound/boss/a/deep.wav": "",
			"sound/boss/hit1.wav": "",
		};
		const result = await resolve(
			[
				"materials/boss/eye.*",
				"models/boss/gib.*",
				"sound/boss/*.wav",
				"sound/none/x*.wav",
			],
			{ tree }
		);
		expect(result.files).toEqual([
			"materials/boss/eye.vmt",
			"materials/boss/eye.vtf",
			"models/boss/gib1.mdl",
			"models/boss/gib2.mdl",
			"models/boss/gib2.vvd",
			"sound/boss/hit1.wav",
		]);
		expect(result.missing.map(({ path }) => path)).toEqual([
			"sound/none/x*.wav",
		]);
	});

	test("finds files in custom folders and names them without the folder", async () => {
		const result = await resolve(["models/boss/a.*", "sound/boss/a.wav"], {
			tree: {
				"custom/b/models/boss/a.mdl": makeMdl(["skin"], ["boss"]),
				"custom/b/sound/boss/a.wav": "",
				"materials/boss/skin.vmt": "",
			},
		});
		expect(result.files).toEqual([
			"materials/boss/skin.vmt",
			"models/boss/a.mdl",
			"sound/boss/a.wav",
		]);
		expect(result.missing).toEqual([]);
	});

	test("ends on models and materials that name each other", async () => {
		const result = await resolve(["models/a/a.mdl", "materials/p/a.vmt"], {
			tree: {
				"materials/p/a.vmt": "patch { include materials/p/b.vmt }",
				"materials/p/b.vmt": "patch { include materials/p/a.vmt }",
				"models/a/a.mdl": makeMdl([], [], ["models/a/b.mdl"]),
				"models/a/b.mdl": makeMdl([], [], ["models/a/a.mdl"]),
			},
		});
		expect(result.files).toHaveLength(4);
	});

	test("keeps a model it cannot read, and says so", async () => {
		const result = await resolve(["models/a/bad.mdl"], {
			tree: { "models/a/bad.mdl": "junk", "models/a/bad.vvd": "" },
		});
		expect(result.files).toEqual(["models/a/bad.mdl", "models/a/bad.vvd"]);
		expect(result.unreadable.map(({ path }) => path)).toEqual([
			"models/a/bad.mdl",
		]);
	});
});
