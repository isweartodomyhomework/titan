// Halloween spell packs (titantf/titan#364): eliminations with Halloween
// spells. titan-law sends `kill` with the death event's `customkill` as the
// kill type (titan-law/combat.sp), and each challenge keeps only the kill
// type of its spell (TF2's TF_CUSTOM_SPELL_* ids, tf2_stocks.inc). Both packs
// never end and are made off: the servers run with `tf_spells_enabled 0`
// (unload_gamemodes.cfg), so staff turn them on in the Challenge Factory for
// Halloween or once a server with spells is up. The season pack job
// (`challenges-ensure-season-pack`, season-pack.ts) creates each one once.
import type { LawFilter } from "@hype/game-contract";

import type { SeasonPack } from "./season-pack";

/** TF2 custom kill ids of the spells (player_death `customkill`). */
export const SPELL_KILL = {
	bats: 73,
	fireball: 70,
	meteorShower: 68,
} as const;

/** Store items of the set bonus (legacy ids). */
const XP_ITEM = 2302;
const GEMS_ITEM = 2303;
const CHEST_ITEM = 2518;

/** Kills of enemy players with the spell of kill type `killType`, anywhere. */
const playerSpellKill = (killType: number): LawFilter => ({
	killTypes: { any: [killType] },
	target: { kind: "human", sameTeam: false, self: false },
	v: 1,
});

/** Kills of robots with the spell of kill type `killType`, in MvM only. */
const robotSpellKill = (killType: number): LawFilter => ({
	gamemodes: { any: ["*mvm*"] },
	killTypes: { any: [killType] },
	target: { kind: "robot", sameTeam: false, self: false },
	v: 1,
});

const REWARDS = [
	{ itemLegacyId: XP_ITEM, quantity: 15_000 },
	{ itemLegacyId: GEMS_ITEM, quantity: 750 },
	{ itemLegacyId: CHEST_ITEM, quantity: 1 },
];

/** Road to a Wizard: spell eliminations of enemy players, on any server. */
export const ROAD_TO_A_WIZARD: SeasonPack = {
	category: "Halloween",
	challenges: [
		{
			description: "Eliminate 25 enemy players with the Meteor Shower spell.",
			filter: playerSpellKill(SPELL_KILL.meteorShower),
			module: "kill",
			name: "Falling Stars",
			points: 25,
		},
		{
			description: "Eliminate 50 enemy players with the Fireball spell.",
			filter: playerSpellKill(SPELL_KILL.fireball),
			module: "kill",
			name: "Fire Starter",
			points: 50,
		},
		{
			description: "Eliminate 25 enemy players with the Swarm of Bats spell.",
			filter: playerSpellKill(SPELL_KILL.bats),
			module: "kill",
			name: "Night Flight",
			points: 25,
		},
	],
	description:
		"Master the Halloween spellbook: eliminate enemy players with Meteor Shower, Fireballs and Swarm of Bats. Finish all three for 15,000 XP, 750 Gems and a Chest.",
	enabled: false,
	expiresAt: null,
	key: "halloween-road-to-a-wizard",
	name: "Road to a Wizard",
	plusMonths: 0,
	rewards: REWARDS,
	unlockAt: new Date("2026-12-22T00:00:00Z"),
};

/** Road to a Robotic Wizard: the same spells against robots in MvM. */
export const ROAD_TO_A_ROBOTIC_WIZARD: SeasonPack = {
	category: "Halloween",
	challenges: [
		{
			description: "Eliminate 50 robots with the Meteor Shower spell in MvM.",
			filter: robotSpellKill(SPELL_KILL.meteorShower),
			module: "kill",
			name: "Scrap Shower",
			points: 50,
		},
		{
			description: "Eliminate 100 robots with the Fireball spell in MvM.",
			filter: robotSpellKill(SPELL_KILL.fireball),
			module: "kill",
			name: "Molten Metal",
			points: 100,
		},
		{
			description: "Eliminate 50 robots with the Swarm of Bats spell in MvM.",
			filter: robotSpellKill(SPELL_KILL.bats),
			module: "kill",
			name: "Rust Bats",
			points: 50,
		},
	],
	description:
		"Turn the spellbook on the robot horde: eliminate robots with Meteor Shower, Fireballs and Swarm of Bats in Mann vs. Machine. Finish all three for 15,000 XP, 750 Gems and a Chest.",
	enabled: false,
	expiresAt: null,
	key: "mvm-road-to-a-robotic-wizard",
	name: "Road to a Robotic Wizard",
	plusMonths: 0,
	rewards: REWARDS,
	unlockAt: new Date("2026-12-22T00:00:00Z"),
};
