import { describe, expect, test } from "bun:test";
import {
	FEATURE_SWITCH_KEYS,
	type FeatureSwitches,
	SWITCHES_OFF,
} from "@hype/contracts/feature-switches";
import { defaultFeatureFlags } from "@hype/contracts/flag-registry";

import {
	readWelcome,
	WELCOME_TILE_COUNT,
	type WelcomeReads,
	welcomeTiles,
} from "./welcome-data";

const SWITCHES_ON = Object.fromEntries(
	FEATURE_SWITCH_KEYS.map((key) => [key, true])
) as FeatureSwitches;
const FLAGS = { ...defaultFeatureFlags(), ...SWITCHES_ON };

const fail = () => Promise.reject(new Error("down"));
const DOWN: WelcomeReads = {
	flags: () => Promise.resolve(defaultFeatureFlags()),
	home: fail,
	me: fail,
	servers: fail,
	switches: () => Promise.resolve(SWITCHES_OFF),
	updates: fail,
};

describe("welcome page", () => {
	test("two full rows of tiles, signed in or not, with no page twice", () => {
		for (const viewer of [null, { role: "user" }]) {
			const hrefs = welcomeTiles(viewer, FLAGS).map((tile) => tile.href);
			expect(hrefs).toHaveLength(WELCOME_TILE_COUNT);
			expect(new Set(hrefs).size).toBe(hrefs.length);
		}
	});

	test("every read down: the page still has its tiles and no figure", async () => {
		const data = await readWelcome(DOWN);
		expect(data.me).toBeNull();
		expect(data.registered).toBeNull();
		expect(data.servers).toBeNull();
		expect(data.updates).toEqual([]);
		expect(data.tiles.length).toBeGreaterThan(0);
	});

	test("a signed-in player never asks for the home payload", async () => {
		let asked = 0;
		const data = await readWelcome({
			...DOWN,
			home: () => {
				asked += 1;
				return Promise.resolve(null);
			},
			me: () =>
				Promise.resolve({
					balances: { gems: 5 },
					level: 12,
					user: { name: "Ari", role: "user" },
				} as unknown as Awaited<ReturnType<WelcomeReads["me"]>>),
		});
		expect(data.me).toEqual({ gems: 5, level: 12, name: "Ari" });
		expect(asked).toBe(0);
	});
});
