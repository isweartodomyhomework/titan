/**
 * Featured stats (#963): up to six numbers a player pins in their profile
 * hero, next to their name and picture. The popover and the launcher's
 * profile show the first three.
 *
 *   GET /api/social/profiles/:steamId/featured-stats → FeaturedStatsView
 *   GET /api/me/featured-stats                       → FeaturedStatsSettings
 *   PUT /api/me/featured-stats  { stats: [...keys] } → FeaturedStatsSettings
 *
 * Only the player's choice (the keys, in order) is saved, on the profile's
 * site settings. Every value is read from the live stats when it is asked
 * for, never stored. An empty choice is the default set.
 *
 * Privacy: a private profile shows no tiles to anyone but its owner and
 * staff. A stat the player's privacy settings hide (the card collector with
 * a private inventory) can't be picked and is never answered.
 *
 * No zod here: the site's profile popover loads this file.
 */

export const FEATURED_STATS_PATH = "/api/me/featured-stats";

/** `/api/social/profiles/<steamId>/featured-stats`. */
export const featuredStatsPath = (steamId: string) =>
	`/api/social/profiles/${steamId}/featured-stats`;

/** Most stats a player can feature. */
export const FEATURED_STATS_MAX = 6;
/** Tiles the profile popover and the launcher's profile show. */
export const FEATURED_STATS_SHORT = 3;

/** How a value reads: the client formats it, the label says what it is. */
export type FeaturedStatUnit =
	| "count"
	| "days"
	| "hours"
	| "level"
	| "rank"
	| "ratio"
	| "rating"
	| "speed";

/** Which privacy setting hides a stat from other players. */
export type FeaturedStatPrivacy = "inventory";

export const FEATURED_STAT_GROUPS = [
	"Career",
	"Combat",
	"Mann vs. Machine",
	"Progression",
	"Collection",
	"Arcade",
	"Dodgeball",
] as const;
export type FeaturedStatGroup = (typeof FEATURED_STAT_GROUPS)[number];

export interface FeaturedStatDef {
	group: FeaturedStatGroup;
	key: string;
	label: string;
	privacy?: FeaturedStatPrivacy;
	unit: FeaturedStatUnit;
}

/**
 * Every stat a player can feature, in the picker's order. Each one is a stat
 * the profile already tracks (Profile.stats, the playtime, the levels, the
 * contracts hub, the arcade). Keys are the API's; never rename one, a saved
 * choice holds it.
 */
export const FEATURED_STATS = [
	{ group: "Career", key: "level", label: "Level", unit: "level" },
	{ group: "Career", key: "xp", label: "Experience", unit: "count" },
	{ group: "Career", key: "playtime", label: "Hours played", unit: "hours" },
	{ group: "Career", key: "rank", label: "Global rank", unit: "rank" },
	{ group: "Career", key: "streak", label: "Days in a row", unit: "days" },
	{ group: "Combat", key: "kills", label: "Kills", unit: "count" },
	{ group: "Combat", key: "kdr", label: "KDR", unit: "ratio" },
	{ group: "Combat", key: "assists", label: "Assists", unit: "count" },
	{ group: "Combat", key: "headshots", label: "Headshots", unit: "count" },
	{ group: "Combat", key: "backstabs", label: "Backstabs", unit: "count" },
	{ group: "Combat", key: "damage", label: "Damage dealt", unit: "count" },
	{ group: "Combat", key: "healing", label: "Healing given", unit: "count" },
	{ group: "Combat", key: "roundsWon", label: "Rounds won", unit: "count" },
	{
		group: "Mann vs. Machine",
		key: "robotKills",
		label: "Robots destroyed",
		unit: "count",
	},
	{
		group: "Mann vs. Machine",
		key: "giantsKilled",
		label: "Giants destroyed",
		unit: "count",
	},
	{
		group: "Mann vs. Machine",
		key: "robotAssists",
		label: "Robot assists",
		unit: "count",
	},
	{ group: "Progression", key: "season", label: "Season level", unit: "level" },
	{
		group: "Progression",
		key: "battlepass",
		label: "Battle pass level",
		unit: "level",
	},
	{
		group: "Progression",
		key: "contracts",
		label: "Contracts done",
		unit: "count",
	},
	{
		group: "Progression",
		key: "quests",
		label: "Quests completed",
		unit: "count",
	},
	{
		group: "Collection",
		key: "itemCollector",
		label: "Item collector",
		unit: "level",
	},
	{
		group: "Collection",
		key: "cardCollector",
		label: "Card collector",
		privacy: "inventory",
		unit: "level",
	},
	{
		group: "Arcade",
		key: "coinflipWins",
		label: "Coinflip wins",
		unit: "count",
	},
	{ group: "Arcade", key: "jackpotWins", label: "Jackpot wins", unit: "count" },
	{
		group: "Dodgeball",
		key: "dodgeballRating",
		label: "Dodgeball rating",
		unit: "rating",
	},
	{
		group: "Dodgeball",
		key: "dodgeballSpeed",
		label: "Dodgeball top speed",
		unit: "speed",
	},
] as const satisfies readonly FeaturedStatDef[];

export type FeaturedStatKey = (typeof FEATURED_STATS)[number]["key"];

export const FEATURED_STAT_KEYS: readonly FeaturedStatKey[] =
	FEATURED_STATS.map((stat) => stat.key);

const BY_KEY: ReadonlyMap<string, FeaturedStatDef> = new Map(
	FEATURED_STATS.map((stat) => [stat.key, stat])
);

/** The definition of `key`; undefined for a key this version doesn't know. */
export const featuredStatDef = (key: string): FeaturedStatDef | undefined =>
	BY_KEY.get(key);

export const isFeaturedStatKey = (key: string): key is FeaturedStatKey =>
	BY_KEY.has(key);

/**
 * With nothing picked: the first six of these that have a value. Longer than
 * six, so a player with no season level or no playtime on record still gets
 * six tiles.
 */
export const FEATURED_STATS_DEFAULT: readonly FeaturedStatKey[] = [
	"level",
	"playtime",
	"season",
	"kills",
	"contracts",
	"robotKills",
	"itemCollector",
	"roundsWon",
	"xp",
];

/** The privacy settings that hide stats (Profile.settings). */
export interface FeaturedStatsPrivacy {
	privateInventory?: boolean | null;
}

/** True when the player's privacy settings hide `key` from other players. */
export function isPrivateStat(
	key: string,
	privacy: FeaturedStatsPrivacy | null | undefined
): boolean {
	const def = BY_KEY.get(key);
	return def?.privacy === "inventory" && Boolean(privacy?.privateInventory);
}

/** One tile: what it is and its value now. */
export interface FeaturedStatTile {
	key: FeaturedStatKey;
	label: string;
	unit: FeaturedStatUnit;
	value: number;
}

export interface FeaturedStatsView {
	/** False: the default set (the player picked nothing). */
	picked: boolean;
	/** In the player's order; only stats with a value. Empty on a private profile. */
	tiles: FeaturedStatTile[];
}

/** The owner's own view, for the picker. */
export interface FeaturedStatsSettings {
	/** Stats the privacy settings hide now: they can't be picked. */
	locked: FeaturedStatKey[];
	/** The saved choice in order; empty means the default set. */
	stats: FeaturedStatKey[];
	/** Every stat's value now; null where the player has none. */
	values: Partial<Record<FeaturedStatKey, number | null>>;
	/** What the hero shows now. */
	view: FeaturedStatsView;
}

export interface FeaturedStatsSave {
	stats: FeaturedStatKey[];
}

/**
 * The keys the hero shows for a saved choice, before values: the saved keys
 * this version knows that privacy allows, or the default list when none are
 * left. Duplicates count once; at most `FEATURED_STATS_MAX` from a choice.
 */
export function featuredKeysOf(
	saved: readonly string[] | null | undefined,
	privacy: FeaturedStatsPrivacy | null | undefined
): { keys: FeaturedStatKey[]; picked: boolean } {
	const keys = [...new Set(saved ?? [])]
		.filter(isFeaturedStatKey)
		.filter((key) => !isPrivateStat(key, privacy))
		.slice(0, FEATURED_STATS_MAX);
	if (keys.length > 0) {
		return { keys, picked: true };
	}
	return {
		keys: FEATURED_STATS_DEFAULT.filter((key) => !isPrivateStat(key, privacy)),
		picked: false,
	};
}

/**
 * Tiles for `keys` from the values read: a stat with no value (null) is left
 * out, never drawn empty; the default set stops at six.
 */
export function featuredTiles(
	keys: readonly FeaturedStatKey[],
	values: Partial<Record<FeaturedStatKey, number | null>>
): FeaturedStatTile[] {
	const tiles: FeaturedStatTile[] = [];
	for (const key of keys) {
		const value = values[key];
		const def = BY_KEY.get(key);
		if (def && typeof value === "number" && Number.isFinite(value)) {
			tiles.push({ key, label: def.label, unit: def.unit, value });
		}
		if (tiles.length === FEATURED_STATS_MAX) {
			break;
		}
	}
	return tiles;
}

/** Every key `featuredView` may read for a saved choice: the choice and the default set. */
export function featuredKeysToRead(
	saved: readonly string[] | null | undefined,
	privacy: FeaturedStatsPrivacy | null | undefined
): FeaturedStatKey[] {
	const chosen = featuredKeysOf(saved, privacy).keys;
	const fallback = featuredKeysOf([], privacy).keys;
	return [...new Set([...chosen, ...fallback])];
}

/**
 * The hero for a saved choice and the values read: the picked tiles, or the
 * default set when nothing is picked or every picked stat has no value now
 * (no season XP yet), so the hero is never bare.
 */
export function featuredView(
	saved: readonly string[] | null | undefined,
	privacy: FeaturedStatsPrivacy | null | undefined,
	values: Partial<Record<FeaturedStatKey, number | null>>
): FeaturedStatsView {
	const chosen = featuredKeysOf(saved, privacy);
	const tiles = featuredTiles(chosen.keys, values);
	if (chosen.picked && tiles.length === 0) {
		return {
			picked: false,
			tiles: featuredTiles(featuredKeysOf([], privacy).keys, values),
		};
	}
	return { picked: chosen.picked, tiles };
}
