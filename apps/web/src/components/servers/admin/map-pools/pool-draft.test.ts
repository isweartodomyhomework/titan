import { describe, expect, test } from "bun:test";

import {
	type MapPoolCatalog,
	type PoolMap,
	poolEntryKey,
} from "@hype/contracts/staff-map-pools";

import {
	addMaps,
	draftChanges,
	draftProblem,
	mapsToAdd,
	moveMap,
	type PoolDraft,
	removeMap,
	switchMissions,
} from "./pool-draft";

/** A pool row's key (no group). */
const key = (map: string) => poolEntryKey({ group: "", map });

const entry = (
	map: string,
	offMissions: string[] = [],
	group = ""
): PoolMap => ({
	group,
	map,
	offMissions,
});
const names = (maps: PoolMap[]) => maps.map((m) => m.map).join(" ");
const ABCD = ["a", "b", "c", "d"].map((map) => entry(map));

const missions: MapPoolCatalog["missions"] = {
	mvm_x: [
		{ label: "One", name: "mvm_x_one", tier: "normal", waves: 6 },
		{ label: "Two", name: "mvm_x_two", tier: "expert", waves: 7 },
	],
};

const saved: PoolDraft = {
	description: "",
	maps: [entry("mvm_x", ["mvm_x_one"]), entry("cp_y")],
	name: "MvM",
};

describe("order", () => {
	test("move down, up, and past either end", () => {
		expect(names(moveMap(ABCD, 0, 2))).toBe("b c a d");
		expect(names(moveMap(ABCD, 3, 0))).toBe("d a b c");
		expect(names(moveMap(ABCD, 1, 99))).toBe("a c d b");
		expect(names(moveMap(ABCD, 1, -1))).toBe("b a c d");
		expect(names(moveMap(ABCD, 9, 0))).toBe("a b c d");
		expect(names(ABCD)).toBe("a b c d");
	});
});

describe("maps", () => {
	test("new maps go to the end; known and unusable names are skipped", () => {
		const next = addMaps(saved.maps, ["CP_Y", "pl_z", "pl_z", "../cfg"]);
		expect(next).toEqual([...saved.maps, entry("pl_z")]);
		expect(names(removeMap(next, key("cp_y")))).toBe("mvm_x pl_z");
	});

	test("missions switch on and off per map", () => {
		const off = switchMissions(saved.maps, key("mvm_x"), ["mvm_x_two"], false);
		expect(off[0]?.offMissions).toEqual(["mvm_x_one", "mvm_x_two"]);
		expect(off[1]).toEqual(entry("cp_y"));
		const on = switchMissions(
			off,
			key("mvm_x"),
			["MVM_X_ONE", "mvm_x_two"],
			true
		);
		expect(on[0]?.offMissions).toEqual([]);
	});

	test("to pick from: the library and MvM maps, without those in the pool", () => {
		const library = ["pl_z", "CP_Y", "ctf_a"];
		expect(mapsToAdd({ library, missions }, [entry("cp_y")])).toEqual([
			"ctf_a",
			"mvm_x",
			"pl_z",
		]);
		expect(mapsToAdd({ library, missions }, saved.maps)).toEqual([
			"ctf_a",
			"pl_z",
		]);
	});
});

describe("saving", () => {
	test("only what changed is sent", () => {
		expect(draftChanges({ ...saved, name: " MvM " }, saved)).toEqual({});
		expect(draftChanges({ ...saved, name: "Casual" }, saved)).toEqual({
			name: "Casual",
		});
		const maps = moveMap(saved.maps, 0, 1);
		expect(draftChanges({ ...saved, maps }, saved)).toEqual({ maps });
	});

	test("the order missions were switched off in is no change", () => {
		const a = { ...saved, maps: [entry("mvm_x", ["p", "q"])] };
		const b = { ...saved, maps: [entry("mvm_x", ["q", "p"])] };
		expect(draftChanges(a, b)).toEqual({});
	});

	test("says why a draft cannot be saved", () => {
		expect(draftProblem(saved, missions)).toBeNull();
		expect(draftProblem({ ...saved, name: "  " }, missions)).toBe(
			"Give the pool a name."
		);
		const maps = switchMissions(saved.maps, key("mvm_x"), ["mvm_x_two"], false);
		expect(draftProblem({ ...saved, maps }, missions)).toBe(
			"Keep at least one mission on for mvm_x, or remove the map."
		);
	});
});
