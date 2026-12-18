import { describe, expect, test } from "bun:test";

import {
	groupEntries,
	playlistOf,
	rotationHas,
	type ServerRotation,
} from "./server-rotation";

const rotation: ServerRotation = {
	groups: groupEntries([
		{ group: "Classics", map: "cp_dustbowl" },
		{ group: "Classics", map: "pl_badwater" },
		{ group: "Payload", map: "pl_badwater" },
		{ group: "Payload", map: "pl_upward" },
	]),
	name: "Multi-Mod",
	serverId: "s1",
};

describe("server rotation", () => {
	test("entries become runs of one group", () => {
		expect(rotation.groups).toEqual([
			{ maps: ["cp_dustbowl", "pl_badwater"], name: "Classics" },
			{ maps: ["pl_badwater", "pl_upward"], name: "Payload" },
		]);
		expect(groupEntries([{ group: "", map: "mvm_a" }])).toEqual([
			{ maps: ["mvm_a"], name: null },
		]);
	});

	test("the playlist is the first group with the map on now", () => {
		expect(playlistOf(rotation, "PL_UPWARD")).toEqual({
			group: "Payload",
			maps: 3,
			name: "Multi-Mod",
		});
		expect(playlistOf(rotation, "pl_badwater").group).toBe("Classics");
		expect(playlistOf(rotation, "koth_x").group).toBeNull();
		expect(rotationHas(rotation, "Cp_Dustbowl")).toBe(true);
		expect(rotationHas(rotation, "koth_x")).toBe(false);
	});
});
