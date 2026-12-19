import type { LegendPower } from "@hype/contracts/legends-hunt";
import type { ItemPick, TfClass } from "@hype/tf-stage";

/**
 * The 7 Legends of the season event, as the trailer names them: seven of
 * Titan's best known players. Each is drawn by the site's own 3D stage
 * (@hype/tf-stage, the TF2 models) in their real loadout: the weapons and
 * cosmetics, with their paint, style and unusual effect, that their class
 * has equipped in TF2 (read from Steam's Web API, 18 Dec 2026). The event
 * roster has the same loadouts, so the robot each one fights as in game
 * wears what is drawn here.
 * The posters are those same stage renders, cut out and saved once
 * (public/legends/seven), so the wall of seven costs no WebGL.
 * Each has a power in the fight, the same as the titan-legends plugin scripts
 * (contract LEGEND_POWERS, docs/game/LEGENDS.md), and the roster's power key
 * gives their signature skill (LEGEND_SIGNATURES, legends-signature.ts).
 */
export interface SevenItem {
	/** The weapon or cosmetic in plain words, for the loadout list. */
	name: string;
	pick: ItemPick;
}

export interface SevenLegend {
	cls: TfClass;
	cosmetics: readonly SevenItem[];
	/** The weapon slot in the merc's hands on the stage. */
	held: "primary" | "secondary" | "melee";
	id: string;
	name: string;
	numeral: string;
	/** Their cut-out on the poster: the same 3D render, saved as a picture. */
	poster: string;
	/** Their twist in the fight, in plain words. */
	power: { name: string; text: string };
	/** The roster's power key (LEGEND_POWERS): picks their signature skill. */
	powerKey: LegendPower;
	/** One real line about them (legacy site data, as the trailer says it). */
	stat: string;
	/** The stat in a few words, for the poster's stamp. */
	tag: string;
	team: "red" | "blu";
	/** The unusual effect over their head, by TF2's particle id. */
	unusual?: number;
	weapons: readonly SevenItem[];
}

/** TF2 paint colours by name, as 0xRRGGBB. */
const PAINT = {
	agedMoustacheGrey: 0x7e_7e_7e,
	aDeepCommitmentToPurple: 0x7d_40_71,
	aDistinctiveLackOfHue: 0x14_14_14,
	extraordinaryAbundanceOfTinge: 0xe6_e6_e6,
	indubitablyGreen: 0x72_9e_42,
	limeGreen: 0x32_cd_32,
	zepheniahsGreed: 0x42_4f_3b,
} as const;

/** TF2's unusual effects by id (effects.json). */
const UNUSUAL = {
	hospitableFestivity: 206,
	purpleEnergy: 10,
} as const;

const item = (
	name: string,
	defindex: number,
	extra?: Omit<ItemPick, "defindex">
): SevenItem => ({
	name,
	pick: { defindex, ...extra },
});

export const SEVEN: readonly SevenLegend[] = [
	{
		cls: "medic",
		cosmetics: [
			item("Night Ward", 31_177, { paint: PAINT.aDeepCommitmentToPurple }),
			item("Medical Monarch", 30_750, { paint: PAINT.indubitablyGreen }),
			item("El Fiestibrero", 31_241, { paint: PAINT.limeGreen }),
		],
		held: "secondary",
		id: "jun",
		name: "Jun",
		numeral: "I",
		poster: "/legends/seven/jun.webp",
		power: {
			name: "Kritzkrieg",
			text: "Heals every robot nearby, and every 15 s pops a Kritzkrieg: 6 s of crits for the whole group.",
		},
		powerKey: "kritzkrieg",
		stat: "Admin since 2019. 4,243 hours on Titan.",
		tag: "4,243 hours",
		team: "red",
		unusual: UNUSUAL.hospitableFestivity,
		weapons: [
			item("Crusader's Crossbow", 305),
			item("Vaccinator", 998),
			item("Amputator", 304),
		],
	},
	{
		cls: "heavy",
		cosmetics: [
			item("Bigger Mann on Campus", 31_435),
			item("Graybanns", 30_104, { style: 2 }),
			item("Killer Exclusive", 538),
		],
		held: "melee",
		id: "poot-man",
		name: "Poot Man",
		numeral: "II",
		poster: "/legends/seven/poot-man.webp",
		power: {
			name: "Brawl",
			text: "Fists up: every 12 s charges in faster and harder to hurt for 4 s, and every kill with the Gloves brings crits.",
		},
		powerKey: "brawl",
		stat: "64,791 chat lines. The most on Titan.",
		tag: "64,791 chat lines",
		team: "blu",
		weapons: [
			item("Huo-Long Heater", 811),
			item("Dalokohs Bar", 159),
			item("Gloves of Running Urgently", 239),
		],
	},
	{
		cls: "soldier",
		cosmetics: [item("Crone's Dome", 920, { paint: PAINT.agedMoustacheGrey })],
		held: "primary",
		id: "lecubon",
		name: "Lecubon",
		numeral: "III",
		poster: "/legends/seven/lecubon.webp",
		power: {
			name: "The Larper",
			text: "Rolls a mode each spawn. Normal: just larping. Mad: under half health, crits and all three banners. Death: a ring that takes 20% health every 3 s. Tryhard: new launcher every 15 s, Ham Shank up close.",
		},
		powerKey: "larper",
		stat: "270,767 kills. The most on Titan.",
		tag: "270,767 kills",
		team: "red",
		// A random launcher and banner each spawn (#973): the stage draws one of each.
		weapons: [
			item("A random rocket launcher", 127),
			item("A random banner", 226),
			item("Ham Shank", 1013),
		],
	},
	{
		cls: "pyro",
		cosmetics: [
			item("Salty Dog", 611, {
				paint: PAINT.aDistinctiveLackOfHue,
				style: 1,
			}),
			item("Winter Wonderland Wrap", 976, { style: 1 }),
			item("Sub Zero Suit", 30_305),
		],
		held: "primary",
		id: "eightsheer",
		name: "Eightsheer",
		numeral: "IV",
		poster: "/legends/seven/eightsheer.webp",
		power: {
			name: "Mimic",
			text: "Borrows another legend's power each time it wakes, and says which one in chat.",
		},
		powerKey: "mimic",
		stat: "Admin since 2020. 1,950 hours on Titan.",
		tag: "1,950 hours",
		team: "red",
		unusual: UNUSUAL.purpleEnergy,
		weapons: [
			item("Rainblower", 741),
			item("Flare Gun", 39),
			item("Powerjack", 214),
		],
	},
	{
		cls: "sniper",
		cosmetics: [
			item("Sir Hootsalot", 917, { style: 1 }),
			item("Dead of Night", 30_309, { style: 1 }),
			item("Head Prize", 30_838, {
				paint: PAINT.extraordinaryAbundanceOfTinge,
			}),
		],
		held: "primary",
		id: "leeroy",
		name: "Leeroy",
		numeral: "V",
		poster: "/legends/seven/leeroy.webp",
		power: {
			name: "Arrow Volley",
			text: "Draws the bow twice as fast, and every 10 s looses 4 s of mini-crit arrows from behind the robots.",
		},
		powerKey: "arrowVolley",
		stat: "On staff since February 2019.",
		tag: "Staff since 2019",
		team: "blu",
		weapons: [
			item("Festive Huntsman", 1005),
			item("Self-Aware Beauty Mark", 1105),
			item("Crossing Guard", 1127),
		],
	},
	{
		cls: "engineer",
		cosmetics: [
			item("Party Hat", 537),
			item("Joe-on-the-Go", 30_403),
			item("Trash Toter", 30_086, { paint: PAINT.zepheniahsGreed }),
		],
		held: "primary",
		id: "dude",
		name: "dude",
		numeral: "VI",
		poster: "/legends/seven/dude.webp",
		power: {
			name: "Revenge Crits",
			text: "Keeps a sentry up. When it falls, the Frontier Justice stores 3 revenge crits, and a new sentry goes up 20 s later.",
		},
		powerKey: "revengeCrits",
		stat: "70 forum threads. The most on Titan.",
		tag: "70 threads",
		team: "red",
		weapons: [
			item("Rescue Ranger", 997),
			item("Wrangler", 140),
			item("Wrench", 197),
		],
	},
	{
		cls: "spy",
		cosmetics: [item("Full Head of Steam", 668), item("Mercenary", 166)],
		held: "secondary",
		id: "fk456",
		name: "fk456",
		numeral: "VII",
		poster: "/legends/seven/fk456.webp",
		power: {
			name: "Cloak",
			text: "Goes invisible for 4 s every 12 s, and walks away from every kill disguised as the victim.",
		},
		powerKey: "cloak",
		stat: "147,520 kills.",
		tag: "147,520 kills",
		team: "blu",
		weapons: [
			item("Ambassador", 61),
			item("Conniver's Kunai", 356),
			item("Dead Ringer", 59),
		],
	},
];
