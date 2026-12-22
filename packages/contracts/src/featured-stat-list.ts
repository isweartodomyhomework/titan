// Featured stats (#963): the list of every stat a player can feature in
// their profile hero, its groups and units. The rest (the default set, the
// tiles, privacy) is in ./featured-stats, which re-exports all of this.
// No zod here: the site's profile popover loads this file.

/** How a value reads: the client formats it, the label says what it is. */
export const FEATURED_STAT_UNITS = [
	"count",
	"credits",
	"days",
	"hours",
	"level",
	"percent",
	"rank",
	"ratio",
	"rating",
	"speed",
] as const;
export type FeaturedStatUnit = (typeof FEATURED_STAT_UNITS)[number];

/** Which privacy setting hides a stat from other players. */
export type FeaturedStatPrivacy = "inventory";

export const FEATURED_STAT_GROUPS = [
	"Career",
	"Combat",
	"Mann vs. Machine",
	"Progression",
	"Events",
	"Collection",
	"Community",
	"Arcade",
	"Dodgeball",
] as const;
export type FeaturedStatGroup = (typeof FEATURED_STAT_GROUPS)[number];

export interface FeaturedStatDef {
	/**
	 * The Profile.stats counter it reads as it is. A stat with a field needs
	 * nothing else: the API reads it from here.
	 */
	field?: string;
	group: FeaturedStatGroup;
	key: string;
	label: string;
	privacy?: FeaturedStatPrivacy;
	/** A record most players never set: 0 is no value, never a tile. */
	record?: true;
	unit: FeaturedStatUnit;
}

/**
 * Every stat a player can feature, in the picker's order: every number the
 * profile shows (#1331), from Profile.stats, the playtime, the ranks, the
 * levels, the contracts, the community and the arcade. Keys are the API's;
 * never rename one, a saved choice holds it (FEATURED_STAT_ALIASES maps a
 * retired key).
 */
export const FEATURED_STATS = [
	{ group: "Career", key: "level", label: "Level", unit: "level" },
	{
		group: "Career",
		key: "lifetimeLevel",
		label: "Lifetime level",
		unit: "level",
	},
	{ group: "Career", key: "xp", label: "Experience", unit: "count" },
	{ group: "Career", key: "playtime", label: "Hours played", unit: "hours" },
	{ group: "Career", key: "rank", label: "Global rank", unit: "rank" },
	{ group: "Career", key: "regionRank", label: "Region rank", unit: "rank" },
	{ group: "Career", key: "countryRank", label: "Country rank", unit: "rank" },
	{ group: "Career", key: "streak", label: "Days in a row", unit: "days" },
	{ group: "Career", key: "credits", label: "Titan Credits", unit: "credits" },
	{ group: "Career", key: "gems", label: "Gems", unit: "count" },
	{
		field: "kills",
		group: "Combat",
		key: "kills",
		label: "Kills",
		unit: "count",
	},
	{ group: "Combat", key: "kdr", label: "KDR", unit: "ratio" },
	{
		field: "assists",
		group: "Combat",
		key: "assists",
		label: "Assists",
		unit: "count",
	},
	{
		field: "deaths",
		group: "Combat",
		key: "deaths",
		label: "Deaths",
		unit: "count",
	},
	{
		field: "headshots",
		group: "Combat",
		key: "headshots",
		label: "Headshots",
		unit: "count",
	},
	{
		field: "backstabs",
		group: "Combat",
		key: "backstabs",
		label: "Backstabs",
		unit: "count",
	},
	{
		field: "damage",
		group: "Combat",
		key: "damage",
		label: "Damage dealt",
		unit: "count",
	},
	{
		field: "healing",
		group: "Combat",
		key: "healing",
		label: "Healing given",
		unit: "count",
	},
	{
		field: "roundsWon",
		group: "Combat",
		key: "roundsWon",
		label: "Rounds won",
		unit: "count",
	},
	{
		field: "robotKills",
		group: "Mann vs. Machine",
		key: "robotKills",
		label: "Robots destroyed",
		unit: "count",
	},
	{
		field: "giantsKilled",
		group: "Mann vs. Machine",
		key: "giantsKilled",
		label: "Giants destroyed",
		unit: "count",
	},
	{
		field: "robotAssists",
		group: "Mann vs. Machine",
		key: "robotAssists",
		label: "Robot assists",
		unit: "count",
	},
	{
		field: "robotDeaths",
		group: "Mann vs. Machine",
		key: "robotDeaths",
		label: "Robot deaths",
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
		// Contract runs plus the legacy quests (#1331): quests are retired.
		group: "Progression",
		key: "contracts",
		label: "Contracts completed",
		unit: "count",
	},
	{
		field: "battlepassTourOfDestruction",
		group: "Events",
		key: "tourOfDestruction",
		label: "Tour of Destruction",
		record: true,
		unit: "level",
	},
	{
		field: "battlepassKillingCamp",
		group: "Events",
		key: "killingCamp",
		label: "Killing Camp",
		record: true,
		unit: "level",
	},
	{
		field: "summerChallenge",
		group: "Events",
		key: "summerChallenge",
		label: "Summer Challenge 2017 damage",
		record: true,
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
		group: "Community",
		key: "activityScore",
		label: "Activity score",
		unit: "count",
	},
	{ group: "Community", key: "posts", label: "Posts", unit: "count" },
	{ group: "Community", key: "comments", label: "Comments", unit: "count" },
	{
		group: "Community",
		key: "postLikes",
		label: "Likes received",
		unit: "count",
	},
	{ group: "Community", key: "postLiked", label: "Posts liked", unit: "count" },
	{
		group: "Community",
		key: "commentLikes",
		label: "Comment likes received",
		unit: "count",
	},
	{
		group: "Community",
		key: "commentLiked",
		label: "Comments liked",
		unit: "count",
	},
	{
		group: "Community",
		key: "subscribed",
		label: "Subscriptions",
		unit: "count",
	},
	{
		group: "Community",
		key: "threads",
		label: "Forum threads",
		unit: "count",
	},
	{
		group: "Community",
		key: "forumComments",
		label: "Forum comments",
		unit: "count",
	},
	{
		group: "Community",
		key: "forumCommentLikes",
		label: "Forum comment likes received",
		unit: "count",
	},
	{
		group: "Community",
		key: "forumCommentLiked",
		label: "Forum comments liked",
		unit: "count",
	},
	{
		group: "Community",
		key: "threadsReacted",
		label: "Threads reacted",
		unit: "count",
	},
	{
		group: "Community",
		key: "forumThreadReactions",
		label: "Forum reactions received",
		unit: "count",
	},
	{
		group: "Community",
		key: "threadsSubscribed",
		label: "Threads subscribed",
		unit: "count",
	},
	{
		group: "Arcade",
		key: "coinflipWins",
		label: "Coinflip wins",
		unit: "count",
	},
	{
		group: "Arcade",
		key: "coinflipLosses",
		label: "Coinflip losses",
		unit: "count",
	},
	{
		group: "Arcade",
		key: "coinflipWinRate",
		label: "Coinflip win rate",
		unit: "percent",
	},
	{ group: "Arcade", key: "jackpotWins", label: "Jackpot wins", unit: "count" },
	{ group: "Arcade", key: "safesOpened", label: "Safes opened", unit: "count" },
	{
		group: "Arcade",
		key: "lotteriesWon",
		label: "Lotteries won",
		unit: "count",
	},
	{
		field: "srDodgeballS2",
		group: "Dodgeball",
		key: "dodgeballRating",
		label: "Dodgeball rating",
		record: true,
		unit: "rating",
	},
	{
		field: "shDodgeballS2",
		group: "Dodgeball",
		key: "dodgeballSeasonHigh",
		label: "Dodgeball season high",
		record: true,
		unit: "rating",
	},
	{
		group: "Dodgeball",
		key: "dodgeballSpeed",
		label: "Dodgeball top speed",
		unit: "speed",
	},
	{
		field: "srDodgeball",
		group: "Dodgeball",
		key: "dodgeballS1Rating",
		label: "Dodgeball season 1 rating",
		record: true,
		unit: "rating",
	},
] as const satisfies readonly FeaturedStatDef[];
