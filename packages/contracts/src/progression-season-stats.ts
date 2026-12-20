/**
 * Season stats (#472): the per-season stat boards brought over from Renown's
 * stat catalogue, limited to what titan's game servers record. Each one is
 * kept per player per season (`SeasonPlayer.stats.<key>`, every key a number
 * that starts at 0). Season XP (`xp`) stays the default board and the one
 * that decides the season ranks and rewards; every other key is a board you
 * can pick on the Seasons page.
 */

/** Every season stat, in the order of the catalogue below. */
export const SEASON_STAT_KEYS = [
	"kills",
	"robotKills",
	"giantsKilled",
	"assists",
	"deaths",
	"damage",
	"headshots",
	"backstabs",
	"critKills",
	"sentryKills",
	"buildingsBuilt",
	"buildingsDestroyed",
	"healing",
	"uberchargesDeployed",
	"revives",
	"captures",
	"creditsCollected",
	"damageTaken",
	"roundsWon",
	"timePlayed",
] as const;
export type SeasonStatKey = (typeof SEASON_STAT_KEYS)[number];

/** The default board: season XP. */
export const SEASON_XP_BOARD = "xp";

/** What a season board can be ranked by: season XP or one season stat. */
export const SEASON_BOARD_STATS = [
	SEASON_XP_BOARD,
	...SEASON_STAT_KEYS,
] as const;
export type SeasonBoardStat = (typeof SEASON_BOARD_STATS)[number];

/** The picker's groups, in the order it lists them. */
export const SEASON_STAT_GROUPS = [
	{ id: "combat", label: "Combat" },
	{ id: "engineer", label: "Engineer" },
	{ id: "medic", label: "Medic" },
	{ id: "objective", label: "Objective" },
	{ id: "economy", label: "Economy" },
	{ id: "survival", label: "Survival" },
] as const;
export type SeasonStatGroup = (typeof SEASON_STAT_GROUPS)[number]["id"];

export interface SeasonStatDef {
	group: SeasonStatGroup;
	id: SeasonStatKey;
	label: string;
	/** Shown = stored / scale (time played: kept in seconds, shown in hours). */
	scale?: number;
	/** What one is called ("kills", "HP restored", "hours"). */
	unit: string;
}

export const SEASON_STATS: readonly SeasonStatDef[] = [
	{ group: "combat", id: "kills", label: "Kills", unit: "kills" },
	{
		group: "combat",
		id: "robotKills",
		label: "Robots destroyed",
		unit: "robots",
	},
	{
		group: "combat",
		id: "giantsKilled",
		label: "Giants destroyed",
		unit: "robots",
	},
	{ group: "combat", id: "assists", label: "Assists", unit: "assists" },
	{ group: "survival", id: "deaths", label: "Deaths", unit: "deaths" },
	{ group: "combat", id: "damage", label: "Damage dealt", unit: "damage" },
	{ group: "combat", id: "headshots", label: "Headshots", unit: "kills" },
	{ group: "combat", id: "backstabs", label: "Backstabs", unit: "kills" },
	{ group: "combat", id: "critKills", label: "Critical kills", unit: "kills" },
	{
		group: "engineer",
		id: "sentryKills",
		label: "Sentry kills",
		unit: "kills",
	},
	{
		group: "engineer",
		id: "buildingsBuilt",
		label: "Buildings built",
		unit: "buildings",
	},
	{
		group: "engineer",
		id: "buildingsDestroyed",
		label: "Buildings destroyed",
		unit: "buildings",
	},
	{
		group: "medic",
		id: "healing",
		label: "Healing given",
		unit: "HP restored",
	},
	{
		group: "medic",
		id: "uberchargesDeployed",
		label: "ÜberCharges deployed",
		unit: "charges",
	},
	{ group: "medic", id: "revives", label: "Revives", unit: "revives" },
	{ group: "objective", id: "captures", label: "Captures", unit: "captures" },
	{
		group: "economy",
		id: "creditsCollected",
		label: "Credits collected",
		unit: "credits",
	},
	{
		group: "survival",
		id: "damageTaken",
		label: "Damage taken",
		unit: "damage",
	},
	{ group: "objective", id: "roundsWon", label: "Rounds won", unit: "rounds" },
	{
		group: "survival",
		id: "timePlayed",
		label: "Time played",
		scale: 3600,
		unit: "hours",
	},
];

/** The Season XP board's name, next to the stat names. */
export const SEASON_XP_LABEL = "Season XP";

/** Every season stat of a player, 0 for the ones they have none of yet. */
export type SeasonStats = Record<SeasonStatKey, number>;

const KEYS: ReadonlySet<string> = new Set(SEASON_BOARD_STATS);

export const isSeasonBoardStat = (value: unknown): value is SeasonBoardStat =>
	typeof value === "string" && KEYS.has(value);

/** The catalogue entry of a stat. */
export function seasonStatDef(key: SeasonStatKey): SeasonStatDef {
	const def = SEASON_STATS.find((s) => s.id === key);
	if (!def) {
		throw new Error(`unknown season stat ${key}`);
	}
	return def;
}

/** The name of a board ("Season XP", "Kills"). */
export const seasonBoardLabel = (stat: SeasonBoardStat): string =>
	stat === SEASON_XP_BOARD ? SEASON_XP_LABEL : seasonStatDef(stat).label;

/**
 * A stored `stats` subdocument as every key: a missing one (rows written
 * before the stats existed, or a stat not counted yet) and anything that is
 * not a finite number read as 0.
 */
export function seasonStatsOf(raw: unknown): SeasonStats {
	const source =
		raw !== null && typeof raw === "object"
			? (raw as Record<string, unknown>)
			: {};
	const out = {} as SeasonStats;
	for (const key of SEASON_STAT_KEYS) {
		const value = source[key];
		out[key] = typeof value === "number" && Number.isFinite(value) ? value : 0;
	}
	return out;
}
