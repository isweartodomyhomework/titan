/**
 * Workshop contract weapon targets (titantf/titan#1003): the weapon groups and
 * single weapons a task may name. See player-contract-targets.ts for how the
 * server turns them into the task's LawFilter.
 */
import type { PlayerContractClass } from "./player-contract-rules";
export interface WeaponTarget {
	/** Classes that can hold it; the designer refuses one none of the task's classes can. */
	classes: readonly PlayerContractClass[];
	/** Entity classnames (every reskin and unlock of that kind counts). */
	classnames?: readonly string[];
	/** Item definition indexes (that weapon and its festive or reskin twins only). */
	defindexes?: readonly number[];
	label: string;
}

const w = (name: string) => `tf_weapon_${name}`;

const MELEE = [
	"bat",
	"bat_fish",
	"bat_giftwrap",
	"bat_wood",
	"bonesaw",
	"bottle",
	"breakable_sign",
	"club",
	"fireaxe",
	"fists",
	"katana",
	"knife",
	"robot_arm",
	"shovel",
	"slap",
	"stickbomb",
	"sword",
	"wrench",
].map(w);

/** Every class (a target any class can use). */
export const ALL_CLASSES: readonly PlayerContractClass[] = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
];

/** Weapon groups: a kind of weapon, every unlock of it included. */
export const PLAYER_CONTRACT_WEAPON_GROUPS = {
	bows: {
		classes: ["medic", "sniper"],
		classnames: [w("compound_bow"), w("crossbow")],
		label: "Bows and crossbows",
	},
	explosives: {
		classes: ["soldier", "demoman"],
		classnames: [
			w("cannon"),
			w("grenadelauncher"),
			w("particle_cannon"),
			w("pipebomblauncher"),
			w("rocketlauncher"),
			w("rocketlauncher_airstrike"),
			w("rocketlauncher_directhit"),
		],
		label: "Explosives (rockets, grenades, stickies)",
	},
	flamethrowers: {
		classes: ["pyro"],
		classnames: [w("flamethrower"), w("rocketlauncher_fireball")],
		label: "Flamethrowers",
	},
	flare_guns: {
		classes: ["pyro"],
		classnames: [w("flaregun"), w("flaregun_revenge")],
		label: "Flare guns",
	},
	grenade_launchers: {
		classes: ["demoman"],
		classnames: [w("cannon"), w("grenadelauncher")],
		label: "Grenade launchers",
	},
	knives: {
		classes: ["spy"],
		classnames: [w("knife")],
		label: "Knives",
	},
	melee: { classes: ALL_CLASSES, classnames: MELEE, label: "Melee weapons" },
	miniguns: {
		classes: ["heavy"],
		classnames: [w("minigun")],
		label: "Miniguns",
	},
	pistols: {
		classes: ["scout", "engineer"],
		classnames: [
			w("handgun_scout_secondary"),
			w("pistol"),
			w("pistol_scout"),
		],
		label: "Pistols",
	},
	revolvers: {
		classes: ["spy"],
		classnames: [w("revolver")],
		label: "Revolvers",
	},
	rocket_launchers: {
		classes: ["soldier"],
		classnames: [
			w("particle_cannon"),
			w("rocketlauncher"),
			w("rocketlauncher_airstrike"),
			w("rocketlauncher_directhit"),
		],
		label: "Rocket launchers",
	},
	scatterguns: {
		classes: ["scout"],
		classnames: [
			w("handgun_scout_primary"),
			w("pep_brawler_blaster"),
			w("scattergun"),
			w("soda_popper"),
		],
		label: "Scatterguns",
	},
	shotguns: {
		classes: ["soldier", "pyro", "heavy", "engineer"],
		classnames: [
			w("sentry_revenge"),
			w("shotgun_building_rescue"),
			w("shotgun_hwg"),
			w("shotgun_primary"),
			w("shotgun_pyro"),
			w("shotgun_soldier"),
		],
		label: "Shotguns",
	},
	smgs: {
		classes: ["sniper"],
		classnames: [w("charged_smg"), w("smg")],
		label: "SMGs",
	},
	sniper_rifles: {
		classes: ["sniper"],
		classnames: [
			w("sniperrifle"),
			w("sniperrifle_classic"),
			w("sniperrifle_decap"),
		],
		label: "Sniper rifles",
	},
	stickybomb_launchers: {
		classes: ["demoman"],
		classnames: [w("pipebomblauncher")],
		label: "Stickybomb launchers",
	},
	swords: {
		classes: ["soldier", "demoman"],
		classnames: [w("katana"), w("sword")],
		label: "Swords",
	},
	syringe_guns: {
		classes: ["medic"],
		classnames: [w("syringegun_medic")],
		label: "Syringe guns",
	},
} as const satisfies Record<string, WeaponTarget>;
export type PlayerContractWeaponGroup =
	keyof typeof PLAYER_CONTRACT_WEAPON_GROUPS;

/**
 * Single weapons. One whose kind no other weapon shares is matched by its
 * classname (its reskins count); one that shares the kind of a stock weapon
 * by its item definition indexes.
 */
export const PLAYER_CONTRACT_WEAPONS = {
	air_strike: {
		classes: ["soldier"],
		classnames: [w("rocketlauncher_airstrike")],
		label: "Air Strike",
	},
	ambassador: {
		classes: ["spy"],
		defindexes: [61, 1006],
		label: "Ambassador",
	},
	axtinguisher: {
		classes: ["pyro"],
		defindexes: [38, 1000],
		label: "Axtinguisher",
	},
	baby_faces_blaster: {
		classes: ["scout"],
		classnames: [w("pep_brawler_blaster")],
		label: "Baby Face's Blaster",
	},
	backburner: {
		classes: ["pyro"],
		defindexes: [40, 1146],
		label: "Backburner",
	},
	bazaar_bargain: {
		classes: ["sniper"],
		classnames: [w("sniperrifle_decap")],
		label: "Bazaar Bargain",
	},
	beggars_bazooka: {
		classes: ["soldier"],
		defindexes: [730],
		label: "Beggar's Bazooka",
	},
	black_box: {
		classes: ["soldier"],
		defindexes: [228, 1085],
		label: "Black Box",
	},
	brass_beast: { classes: ["heavy"], defindexes: [312], label: "Brass Beast" },
	classic: {
		classes: ["sniper"],
		classnames: [w("sniperrifle_classic")],
		label: "Classic",
	},
	cow_mangler: {
		classes: ["soldier"],
		classnames: [w("particle_cannon")],
		label: "Cow Mangler 5000",
	},
	crusaders_crossbow: {
		classes: ["medic"],
		classnames: [w("crossbow")],
		label: "Crusader's Crossbow",
	},
	degreaser: { classes: ["pyro"], defindexes: [215], label: "Degreaser" },
	direct_hit: {
		classes: ["soldier"],
		classnames: [w("rocketlauncher_directhit")],
		label: "Direct Hit",
	},
	dragons_fury: {
		classes: ["pyro"],
		classnames: [w("rocketlauncher_fireball")],
		label: "Dragon's Fury",
	},
	equalizer: { classes: ["soldier"], defindexes: [128], label: "Equalizer" },
	eyelander: {
		classes: ["demoman"],
		defindexes: [132, 1082],
		label: "Eyelander",
	},
	force_a_nature: {
		classes: ["scout"],
		defindexes: [45, 1078],
		label: "Force-A-Nature",
	},
	frontier_justice: {
		classes: ["engineer"],
		classnames: [w("sentry_revenge")],
		label: "Frontier Justice",
	},
	gunslinger: {
		classes: ["engineer"],
		classnames: [w("robot_arm")],
		label: "Gunslinger",
	},
	half_zatoichi: {
		classes: ["soldier", "demoman"],
		classnames: [w("katana")],
		label: "Half-Zatoichi",
	},
	holy_mackerel: {
		classes: ["scout"],
		classnames: [w("bat_fish")],
		label: "Holy Mackerel",
	},
	huntsman: {
		classes: ["sniper"],
		classnames: [w("compound_bow")],
		label: "Huntsman",
	},
	kunai: { classes: ["spy"], defindexes: [356], label: "Conniver's Kunai" },
	liberty_launcher: {
		classes: ["soldier"],
		defindexes: [414],
		label: "Liberty Launcher",
	},
	loch_n_load: {
		classes: ["demoman"],
		defindexes: [308],
		label: "Loch-n-Load",
	},
	loose_cannon: {
		classes: ["demoman"],
		classnames: [w("cannon")],
		label: "Loose Cannon",
	},
	machina: {
		classes: ["sniper"],
		defindexes: [526, 30665],
		label: "Machina",
	},
	manmelter: {
		classes: ["pyro"],
		classnames: [w("flaregun_revenge")],
		label: "Manmelter",
	},
	market_gardener: {
		classes: ["soldier"],
		defindexes: [416],
		label: "Market Gardener",
	},
	natascha: { classes: ["heavy"], defindexes: [41], label: "Natascha" },
	original: { classes: ["soldier"], defindexes: [513], label: "Original" },
	phlogistinator: {
		classes: ["pyro"],
		defindexes: [594],
		label: "Phlogistinator",
	},
	pomson: {
		classes: ["engineer"],
		classnames: [w("drg_pomson")],
		label: "Pomson 6000",
	},
	rescue_ranger: {
		classes: ["engineer"],
		classnames: [w("shotgun_building_rescue")],
		label: "Rescue Ranger",
	},
	righteous_bison: {
		classes: ["soldier"],
		classnames: [w("raygun")],
		label: "Righteous Bison",
	},
	sandman: {
		classes: ["scout"],
		classnames: [w("bat_wood")],
		label: "Sandman",
	},
	scottish_resistance: {
		classes: ["demoman"],
		defindexes: [130],
		label: "Scottish Resistance",
	},
	shortstop: {
		classes: ["scout"],
		classnames: [w("handgun_scout_primary")],
		label: "Shortstop",
	},
	soda_popper: {
		classes: ["scout"],
		classnames: [w("soda_popper")],
		label: "Soda Popper",
	},
	sydney_sleeper: {
		classes: ["sniper"],
		defindexes: [230],
		label: "Sydney Sleeper",
	},
	tomislav: { classes: ["heavy"], defindexes: [424], label: "Tomislav" },
	ubersaw: { classes: ["medic"], defindexes: [37, 1003], label: "Ubersaw" },
	ullapool_caber: {
		classes: ["demoman"],
		classnames: [w("stickbomb")],
		label: "Ullapool Caber",
	},
	wrap_assassin: {
		classes: ["scout"],
		classnames: [w("bat_giftwrap")],
		label: "Wrap Assassin",
	},
	your_eternal_reward: {
		classes: ["spy"],
		defindexes: [225],
		label: "Your Eternal Reward",
	},
} as const satisfies Record<string, WeaponTarget>;
export type PlayerContractWeapon = keyof typeof PLAYER_CONTRACT_WEAPONS;
