import { afterEach, describe, expect, test } from "bun:test";
import { Color, RepeatWrapping, SRGBColorSpace, TextureLoader } from "three";

import type { StageKit } from "../src/kit";
import { LIGHTS } from "../src/lighting";
import { isTeamId, TEAM_COLORS, TEAM_IDS } from "../src/team";
import {
	createTeamSkins,
	materialKey,
	skinIndexSchema,
	skinLookup,
} from "../src/team-skins";

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

/** Serves `<base>/skins/blu.json` as `body`, or a 404 for null. */
function serveSkins(base: string, body: unknown) {
	globalThis.fetch = ((url: string) =>
		Promise.resolve(
			url === `${base}/skins/blu.json` && body !== null
				? Response.json(body)
				: new Response("missing", { status: 404 })
		)) as typeof fetch;
}

// Only what team skins take from three.
const kit = {
	THREE: { Color, RepeatWrapping, SRGBColorSpace, TextureLoader },
} as unknown as StageKit;

describe("team skins", () => {
	test("the teams and their colours", () => {
		expect(TEAM_IDS).toEqual(["red", "blu"]);
		expect(TEAM_COLORS).toEqual({ blu: "#5885a2", red: "#b8383b" });
		expect(isTeamId("blu")).toBe(true);
		expect(isTeamId("blue")).toBe(false);
	});

	test("a material is known by its TF2 path, however it is written", () => {
		expect(materialKey("models/player/soldier/soldier_red")).toBe(
			"models/player/soldier/soldier_red"
		);
		expect(
			materialKey("Materials\\Models\\Player\\Soldier\\Soldier_Red.vmt")
		).toBe("models/player/soldier/soldier_red");
	});

	test("reads the index skins.py writes", () => {
		const index = skinIndexSchema.parse({
			materials: {
				"models/player/items/scout/cap_red": { tint: "#5885a2" },
				"models/player/soldier/soldier_red": {
					map: "models/player/soldier/soldier_blue",
				},
			},
			version: 1,
		});
		expect(Object.keys(index.materials)).toHaveLength(2);
		expect(
			skinIndexSchema.safeParse({
				materials: { a: { map: "x", paint: 1 } },
				version: 1,
			}).success
		).toBe(false);
	});

	test("finds the look of a material whose name the converter cut short", () => {
		const jacket = "models/workshop/player/items/all_class/xmas2013_jacket_s2";
		const emblem =
			"models/workshop/player/items/medic/dec15_medic_winter_jacket2";
		const guard = "models/workshop/weapons/c_models/c_crossing_guard";
		const medigun = "models/workshop/weapons/c_models/c_medigun_defense";
		const find = skinLookup({
			[`${emblem}_emblem/dec15_medic_winter_jacket2_emblem`]: {
				tint: "#000003",
			},
			[`${emblem}_emblem2/dec15_medic_winter_jacket2_emblem2`]: {
				tint: "#000004",
			},
			[`${guard}/c_crossing_guard_lights`]: { tint: "#000005" },
			[`${jacket}/xmas2013_jacket_s2`]: { tint: "#000001" },
			[`${jacket}/xmas2013_jacket_s2_1`]: { tint: "#000002" },
			[`${medigun}/c_medigun_defense`]: { tint: "#000006" },
			[`${medigun}/c_medigun_defensepack`]: { tint: "#000007" },
			"models/player/items/scout/cap_red": { tint: "#000008" },
		});
		// Whole names, as before.
		expect(find("models/player/items/scout/cap_red")?.tint).toBe("#000008");
		expect(find("models/player/items/scout/cap_blue")).toBeUndefined();
		// Cut at 63, and its twin at 62: told apart by their textures.
		expect(find(`${jacket}/xmas2`, "xmas2013_jacket_s2_1_color")?.tint).toBe(
			"#000002"
		);
		expect(find(`${jacket}/xmas`, "xmas2013_jacket_s2_color")?.tint).toBe(
			"#000001"
		);
		expect(
			find(`${emblem}_e`, "dec15_medic_winter_jacket2_emblem_color")?.tint
		).toBe("#000003");
		expect(find(`${medigun}/c_medigun_de`, "c_medigun_defense")?.tint).toBe(
			"#000006"
		);
		expect(find(`${medigun}/c_medigun_de`, "c_medigun_defensepack")?.tint).toBe(
			"#000007"
		);
		// A cut name whose texture names none of the keys it starts keeps RED:
		// the Crossing Guard's body has no BLU look, only its lights do.
		expect(find(`${guard}/c_crossing_gu`, "c_crossing_guard")).toBeUndefined();
		expect(find(`${jacket}/xmas2`)).toBeUndefined();
		// A short name is never read as the start of another.
		expect(find("models/player/items/scout/cap", "cap_red")).toBeUndefined();
	});

	test("knows whether the site has BLU skins; RED always", async () => {
		serveSkins("/with", {
			materials: { "models/player/soldier/soldier_red": { tint: "#5885a2" } },
			version: 1,
		});
		const withSkins = createTeamSkins(kit, "/with");
		expect(await withSkins.has("blu")).toBe(true);
		expect(await withSkins.skin("blu")).not.toBeNull();
		expect(await withSkins.skin("red")).toBeNull();

		serveSkins("/without", null);
		const without = createTeamSkins(kit, "/without");
		expect(await without.has("blu")).toBe(false);
		expect(await without.has("red")).toBe(true);
	});

	test("the map's own light is 2Fort noon until a map says otherwise", () => {
		const { name: _map, ...mapLight } = LIGHTS.map;
		const { name: _noon, ...noon } = LIGHTS.noon;
		expect(mapLight).toEqual(noon);
	});
});
