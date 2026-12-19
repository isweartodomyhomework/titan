// Trading card sets released after the legacy import (#350). The old site only
// ever shipped Series 1 (legacy ids 3201-3209); later sets are defined here and
// written to the catalog by the ensure-card-series job, so a release goes live
// with the API deploy. Each card keeps a legacy id in its set's range because
// every card path (set list, craft, collection book) selects a set by legacy id.
import { StoreItemModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

export interface CardDef {
	description: string;
	/** Framed 512x512 tile; the full art is the same path with `_full.jpg`. */
	image: string;
	legacyId: number;
	name: string;
	quality: "Common" | "Epic" | "Legendary" | "Rare" | "Uncommon";
}

const S2_ART = "https://media.titan.tf/cards/series2";

const mapCard = (
	legacyId: number,
	slug: string,
	map: string,
	quality: CardDef["quality"],
	rank: number,
	hours: string,
	mode: string
): CardDef => ({
	description: `Titan's #${rank} most played map: ${hours} hours on Titan servers from 2020 to 2025. ${mode}. Art from an in-game screenshot.`,
	image: `${S2_ART}/${slug}.png`,
	legacyId,
	name: `Trading Card Series 2: ${map}`,
	quality,
});

/**
 * Series 2: Titan Maps, the 8 maps played the most hours on Titan (every
 * session from Jan 2020 to Mar 2025), as shown in the Return of the Legends
 * trailer. Rarer cards for the most played maps.
 */
export const SERIES_2_CARDS: CardDef[] = [
	mapCard(
		3801,
		"orange_plaza",
		"Orange Plaza",
		"Legendary",
		1,
		"39,420",
		"Control Point"
	),
	mapCard(
		3802,
		"orange_transport",
		"Orange Transport",
		"Epic",
		2,
		"21,132",
		"Control Point"
	),
	mapCard(
		3803,
		"the_waves",
		"The Waves",
		"Epic",
		3,
		"16,944",
		"Machine Attacks 8"
	),
	mapCard(
		3804,
		"main_base",
		"Main Base",
		"Rare",
		4,
		"9,365",
		"Machine Attacks 15"
	),
	mapCard(
		3805,
		"mann_city",
		"Mann City",
		"Uncommon",
		5,
		"8,307",
		"Machine Attacks 14"
	),
	mapCard(
		3806,
		"the_trial",
		"The Trial",
		"Uncommon",
		6,
		"8,227",
		"Machine Attacks 7"
	),
	mapCard(
		3807,
		"orange_x7",
		"Orange X7",
		"Common",
		7,
		"8,197",
		"Control Point"
	),
	mapCard(3808, "dust", "Dust", "Common", 8, "7,798", "Machine Attacks 13"),
];

const S3_ART = "https://titan.tf/art/cards/series3";

/** Legacy id of the Series 3 card of the legend in `slot` (1-7). */
export const SERIES_3_FIRST_ID = 3821;
export const series3CardId = (slot: number): number =>
	SERIES_3_FIRST_ID + slot - 1;

const legendCard = (
	slot: number,
	slug: string,
	name: string,
	numeral: string,
	className: string,
	signature: string,
	line: string,
	quality: CardDef["quality"]
): CardDef => ({
	description: `Legend ${numeral} of Return of the Legends: ${name}, the ${className}. Signature skill: ${signature}. ${line} Drops when ${name} or one of ${name}'s robots falls. Art from ${name}'s Return of the Legends poster.`,
	image: `${S3_ART}/${slug}.png`,
	legacyId: series3CardId(slot),
	name: `Trading Card Series 3: ${name}`,
	quality,
});

/**
 * Series 3: The Legends, one card per boss of Return of the Legends (#903), in
 * the in-game look of the legend roster (#860), with their signature skill
 * (#867) and one real line about them. A legend and its robots drop its own
 * card (#863). Later legends wake later and are rarer: 2 Uncommon, 2 Rare,
 * 2 Epic, 1 Legendary.
 */
export const SERIES_3_CARDS: CardDef[] = [
	legendCard(
		1,
		"jun",
		"Jun",
		"I",
		"Medic",
		"Nuclear Option",
		"Admin since 2019. 4,243 hours on Titan.",
		"Uncommon"
	),
	legendCard(
		2,
		"poot-man",
		"Poot Man",
		"II",
		"Heavy",
		"Wall of Text",
		"64,791 chat lines. The most on Titan.",
		"Uncommon"
	),
	legendCard(
		3,
		"lecubon",
		"Lecubon",
		"III",
		"Soldier",
		"The Larper",
		"270,767 kills. The most on Titan.",
		"Rare"
	),
	legendCard(
		4,
		"eightsheer",
		"Eightsheer",
		"IV",
		"Pyro",
		"Purple Inferno",
		"Admin since 2020. 1,950 hours on Titan.",
		"Rare"
	),
	legendCard(
		5,
		"leeroy",
		"Leeroy",
		"V",
		"Sniper",
		"Hunter's Mark",
		"On staff since February 2019.",
		"Epic"
	),
	legendCard(
		6,
		"dude",
		"dude",
		"VI",
		"Engineer",
		"Thread Lock",
		"70 forum threads. The most on Titan.",
		"Epic"
	),
	legendCard(
		7,
		"fk456",
		"fk456",
		"VII",
		"Spy",
		"Backstab Tour",
		"147,520 kills.",
		"Legendary"
	),
];

/** Every card defined here, for all released sets. */
export const RELEASED_CARDS: CardDef[] = [...SERIES_2_CARDS, ...SERIES_3_CARDS];

/**
 * Adds any released card missing from the catalog. Existing cards are left as
 * they are (staff edits stay). Safe to run often and on several API instances:
 * the unique legacy id turns a race into a no-op. Returns how many were added.
 */
export async function ensureCardSeries(
	cards: CardDef[] = RELEASED_CARDS
): Promise<number> {
	const have = new Set(
		(
			await StoreItemModel.find(
				{ legacyId: { $in: cards.map((c) => c.legacyId) } },
				{ legacyId: 1 }
			).lean()
		).map((d) => d.legacyId)
	);
	const missing = cards.filter((c) => !have.has(c.legacyId));
	let added = 0;
	for (const card of missing) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: a handful of inserts, each may lose a race on its own
			await StoreItemModel.create({
				...card,
				isGiftable: true,
				isMarketable: true,
				isTradable: true,
				maxLevel: 100,
				minLevel: 1,
				price: 0,
				type: "Trading Card",
			});
			added += 1;
		} catch (err) {
			if (!isDuplicateKeyError(err)) {
				throw err;
			}
		}
	}
	return added;
}
