import { describe, expect, test } from "bun:test";

import {
	MA_WEAPON_BANS_FALLBACK,
	parseMaWeaponBans,
	runsMachineAttacks,
} from "./ma-weapon-bans";

const entry = {
	class: "Sniper",
	id: 752,
	name: "Hitman's Heatmaker",
	reason: "Crashes everyone else.",
	slot: "primary",
	source: "https://github.com/titantf/Issue-Tracking/issues/85",
	stock: { ammo: 25, classname: "tf_weapon_sniperrifle", clip: -1, id: 14 },
};

describe("parseMaWeaponBans", () => {
	test("reads the repo file's weapons", () => {
		expect(parseMaWeaponBans({ weapons: [entry] })).toEqual([
			{
				id: 752,
				name: "Hitman's Heatmaker",
				playerClass: "Sniper",
				reason: "Crashes everyone else.",
				source: "https://github.com/titantf/Issue-Tracking/issues/85",
			},
		]);
	});

	test("refuses a file with a bad entry, so the copy is shown", () => {
		expect(parseMaWeaponBans(null)).toBeNull();
		expect(parseMaWeaponBans({ weapons: [] })).toBeNull();
		expect(
			parseMaWeaponBans({ weapons: [{ ...entry, id: "752" }] })
		).toBeNull();
		expect(
			parseMaWeaponBans({ weapons: [{ ...entry, source: "http://x" }] })
		).toBeNull();
		expect(
			parseMaWeaponBans({ weapons: [{ ...entry, reason: "x".repeat(192) }] })
		).toBeNull();
	});

	test("the copy is a valid list", () => {
		expect(MA_WEAPON_BANS_FALLBACK.length).toBeGreaterThan(0);
		expect(new Set(MA_WEAPON_BANS_FALLBACK.map((b) => b.id)).size).toBe(
			MA_WEAPON_BANS_FALLBACK.length
		);
	});
});

describe("runsMachineAttacks", () => {
	test("by name, map or mission", () => {
		expect(
			runsMachineAttacks({
				state: { hostname: "titan.tf DE | Machine Attacks" },
			})
		).toBe(true);
		expect(runsMachineAttacks({ state: { map: "mvm_ma_ep1_3_v4" } })).toBe(
			true
		);
		expect(
			runsMachineAttacks({ state: { mission: "mvm_x_machineattacks" } })
		).toBe(true);
		expect(
			runsMachineAttacks({
				alias: "titan.tf HK | MvM",
				state: { hostname: "titan.tf HK | MvM", map: "mvm_coaltown" },
			})
		).toBe(false);
	});
});
