// Mission list generator (`bun run game:missions`): names, difficulties and
// wave counts follow titan-mvm/catalog.sp, and the committed list is up to date.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	isPoolMap,
	isPoolMission,
	POOL_OFF_MISSIONS_MAX,
} from "../../packages/contracts/src/staff-map-pools";
import {
	buildMissions,
	countWaves,
	describePopfile,
	MISSIONS_PATH,
	mapOfPopfile,
	renderMissions,
	tierOf,
} from "./gen-missions";

/** The marks between the fields and the missions of a row. */
const SEPARATOR = /[|;]/u;

describe("popfile names", () => {
	test("difficulty words", () => {
		expect(
			["adv", "exp2", "int", "easy", "666", "boss", "12"].map(tierOf)
		).toEqual([
			"advanced",
			"expert",
			"intermediate",
			"normal",
			"666",
			"other",
			"other",
		]);
	});

	test("label and difficulty", () => {
		expect(describePopfile("mvm_alps", "mvm_alps")).toEqual({
			label: "Default mission",
			tier: "other",
		});
		expect(describePopfile("mvm_alps", "mvm_alps_exp_last_stand")).toEqual({
			label: "Last Stand",
			tier: "expert",
		});
		expect(describePopfile("mvm_alps", "mvm_alps_advanced2")).toEqual({
			label: "Advanced 2",
			tier: "advanced",
		});
	});

	test("belong to the longest map name they start with", () => {
		const maps = ["mvm_alps", "mvm_alps_b2", "mvm_alpsville"];
		expect(mapOfPopfile(maps, "mvm_alps_b2_adv")).toBe("mvm_alps_b2");
		expect(mapOfPopfile(maps, "MVM_Alps_adv")).toBe("mvm_alps");
		expect(mapOfPopfile(maps, "mvm_alp_adv")).toBeNull();
	});
});

test("waves are the Wave blocks right below the root", () => {
	expect(
		countWaves(`#base robot_standard.pop
WaveSchedule
{
	Templates { Wave { } }
	// Wave { }
	Wave
	{
		WaveSpawn { Name "Wave { not a block }" }
	}
	"wave" { }
}`)
	).toBe(2);
});

describe("the committed list", () => {
	const missions = buildMissions();

	test("is what `bun run game:missions` writes", () => {
		const path = join(import.meta.dir, "..", "..", MISSIONS_PATH);
		expect(readFileSync(path, "utf8").replaceAll("\r\n", "\n")).toBe(
			renderMissions(missions)
		);
	});

	test("has only names a pool can hold, and no separator in them", () => {
		expect(missions.size).toBeGreaterThan(0);
		for (const [map, list] of missions) {
			expect({ map, ok: isPoolMap(map) }).toEqual({ map, ok: true });
			expect(list.length).toBeLessThanOrEqual(POOL_OFF_MISSIONS_MAX);
			for (const { label, name } of list) {
				expect({ name, ok: isPoolMission(name) }).toEqual({ name, ok: true });
				expect(label).not.toMatch(SEPARATOR);
			}
		}
	});
});
