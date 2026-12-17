/**
 * Guild rivals and trophies (looks only: nothing here pays guild XP, credits
 * or items). Each Monday, once last week is placed, guilds that scored are
 * paired with a guild of their strength (./guilds-rules `pairRivals`); the
 * pair races on the week's score. Trophies are what a guild has won: a top
 * three week, a picked contract that reached gold, a beaten rival.
 * GET /api/guilds/:tag/rival-trophies, and part of the last week results.
 */
import { z } from "zod";

/** A guild as the rival card and the trophy notes draw it. */
export const guildFlagSchema = z.object({
	color: z.string(),
	emblem: z.string(),
	id: z.string(),
	name: z.string(),
	tag: z.string(),
});
export type GuildFlagDto = z.infer<typeof guildFlagSchema>;

/** This week's rival and the running score of both guilds. */
export const guildRivalSchema = z.object({
	guild: guildFlagSchema,
	/** What the pair was matched on, from the weeks before this one. */
	matchedOn: z.object({
		ourActive: z.number().int(),
		ourAverage: z.number().int(),
		theirActive: z.number().int(),
		theirAverage: z.number().int(),
	}),
	/** The rival's members now; 0 once it is disbanded. */
	memberCount: z.number().int(),
	ourScore: z.number().int(),
	theirScore: z.number().int(),
});
export type GuildRivalDto = z.infer<typeof guildRivalSchema>;

/** How a closed week's rivalry ended. */
export const guildRivalResultSchema = z.object({
	guild: guildFlagSchema,
	ourScore: z.number().int(),
	theirScore: z.number().int(),
});
export type GuildRivalResult = z.infer<typeof guildRivalResultSchema>;

export const GUILD_TROPHY_KINDS = [
	"week-1",
	"week-2",
	"week-3",
	"gold-contract",
	"rival-cup",
] as const;
export type GuildTrophyKind = (typeof GUILD_TROPHY_KINDS)[number];

/** One trophy; the web writes its words from these parts. */
export const guildTrophySchema = z.object({
	/** The contract that reached gold ("gold-contract"). */
	contract: z.string().nullable(),
	id: z.string(),
	kind: z.enum(GUILD_TROPHY_KINDS),
	/** Guilds that scored that week ("week-1" to "week-3"). */
	of: z.number().int().nullable(),
	/** The beaten rival's tag ("rival-cup"). */
	rivalTag: z.string().nullable(),
	/** Monday 00:00 UTC of the week it was won in. */
	weekStart: z.string(),
	/** When that week ended. */
	wonAt: z.string(),
});
export type GuildTrophy = z.infer<typeof guildTrophySchema>;

/** GET /:tag/rival-trophies: the HQ's rival card and trophy shelf (members). */
export const guildRivalTrophiesSchema = z.object({
	/**
	 * True once this week's rivals were paired (last week is placed). With
	 * `rival` null it means no guild was close enough, or the guild scored
	 * nothing last week.
	 */
	matched: z.boolean(),
	rival: guildRivalSchema.nullable(),
	/** Newest first. */
	trophies: z.array(guildTrophySchema),
	week: z.object({
		endsAt: z.string(),
		number: z.number().int(),
		startsAt: z.string(),
	}),
});
export type GuildRivalTrophies = z.infer<typeof guildRivalTrophiesSchema>;
