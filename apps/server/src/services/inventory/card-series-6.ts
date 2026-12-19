// Trading Card Series 6: Machine Attacks (#247), in its own file next to the
// other sets in card-series.ts, which releases it with them.
import type { CardDef } from "./card-series";

const S6_ART = "https://titan.tf/art/cards/series6";

/** Legacy ids of Series 6 (#247), first and last. */
export const SERIES_6_RANGE = [3861, 3872] as const;

const MA = "Machine Attacks, the MvM campaign on Titan's MvM servers";
const S6_DROP = "Drops more often on Titan's MvM servers.";

const mvmCard = (
	legacyId: number,
	slug: string,
	name: string,
	who: string,
	art: string,
	quality: CardDef["quality"]
): CardDef => ({
	description: `${who} ${S6_DROP} ${art}`,
	image: `${S6_ART}/${slug}.png`,
	legacyId,
	name: `Trading Card Series 6: ${name}`,
	quality,
});

const reaperCard = (
	legacyId: number,
	slug: string,
	name: string,
	className: string,
	line: string,
	episode: string,
	quality: CardDef["quality"]
): CardDef =>
	mvmCard(
		legacyId,
		slug,
		name,
		`${name}, the Reaper ${className} of ${MA}. ${line}`,
		`Art from the robot model on ma.titan.tf, over an in-game screenshot of Episode ${episode}.`,
		quality
	);

/**
 * Series 6: Machine Attacks (#247), the villains of Machine Attacks, the
 * campaign Titan's MvM servers run: Gray Mann's nine Reapers in the order the
 * RED team meets them, the Tank, a Titan robot and Gray Mann. Later Reapers
 * are rarer, the two big robots sit a step lower and Gray Mann, the end of the
 * campaign, is the one Legendary: 3 Common, 3 Uncommon, 3 Rare, 2 Epic,
 * 1 Legendary. Half the play-timer card drops on an MvM server are from this
 * set (see `rollTimerCard`).
 */
export const SERIES_6_CARDS: CardDef[] = [
	reaperCard(
		3861,
		"cymanic",
		"Cymanic",
		"Soldier",
		"The first Reaper the RED team meets, on the road into town in Episode 4: Reaper. His last form fires crit nuke rockets while he rocket jumps.",
		"4",
		"Common"
	),
	reaperCard(
		3862,
		"jakete",
		"Jakete",
		"Scout",
		"The second Reaper of Episode 4: he switches off the big elevator's controller and stands in the way.",
		"4",
		"Common"
	),
	reaperCard(
		3863,
		"bannai",
		"Bannai",
		"Demoman",
		"Sent alone against the RED team at the end of Episode 6: The Mastermind. Known for his Samurai form and the bomb he leaves behind.",
		"6",
		"Uncommon"
	),
	reaperCard(
		3864,
		"duvada",
		"Duvada",
		"Sniper",
		"Waits at the end of Episode 7: The Trial, after 50 giant robots, and tells the RED team the robots' plan. Fights with Crocodile pets and Jarate.",
		"7",
		"Uncommon"
	),
	mvmCard(
		3865,
		"tank",
		"Tank",
		`The Tank of ${MA}. Episode 8: The Waves sends them up to five at a time with 25,000 health each, and Episode 15 sends ten with 40,000.`,
		"Art from TF2's own tank model, over an in-game screenshot of Episode 15.",
		"Common"
	),
	reaperCard(
		3866,
		"spencer",
		"Spencer",
		"Heavy",
		"Gray Mann calls him in for the last wave of Episode 8: The Waves, Titan's most played MvM map. He insists he is the real Heavy.",
		"8",
		"Rare"
	),
	reaperCard(
		3867,
		"krizauba",
		"KrizaUba",
		"Medic",
		"He hunts the RED team aboard Gray's battleship in Episode 10: Death Ahead to avenge his best friend Spencer, and brings a Titan robot into every form after the first.",
		"10",
		"Rare"
	),
	mvmCard(
		3868,
		"titan",
		"Titan Heavy",
		`A Titan robot of ${MA}: five times normal size, 50,000 health, firing twice as fast with 14x damage. Titans fight in Episodes 10 to 15.`,
		"Art from the robot model on ma.titan.tf, over an in-game screenshot of Episode 10.",
		"Uncommon"
	),
	reaperCard(
		3869,
		"tinke",
		"Tinke",
		"Engineer",
		"He stands between the RED team and Metalgen at the end of Episode 11: We Are Back!, with sentries, teleports and a floor that drops you into the water.",
		"11",
		"Rare"
	),
	reaperCard(
		3870,
		"metalgen",
		"Metalgen",
		"Spy",
		"The mind behind the robots: he kills the BLU Spy and gasses the RED team in Episode 10, and takes four forms to beat in Episode 12.",
		"12",
		"Epic"
	),
	reaperCard(
		3871,
		"maha",
		"Maha",
		"Pyro",
		"He waits at the bridge to Mann City at the end of Episode 13: Dust. He talks only in mumbles, and his third form's airblast throws you into the sky.",
		"13",
		"Epic"
	),
	mvmCard(
		3872,
		"graymann",
		"Gray Mann",
		`Gray Mann, the creator of the robots and the final boss of ${MA}. He first speaks in Episode 8 and waits behind glass at the end of Episode 16b: The Gray Arena.`,
		"Art from his model in the Episode 16b map, over an in-game screenshot of Episode 16.",
		"Legendary"
	),
];
