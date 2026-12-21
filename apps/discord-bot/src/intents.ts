// The Gateway intents the presence service asks for, as bit values. Biome
// forbids bitwise operators, so they are added up and tested with division.

/** Gateway intents this service may ask for (bit values, added up). */
export const Intent = {
	/** 1 << 12: MESSAGE_CREATE in DMs with the bot (DMs only, not servers). */
	DirectMessages: 4096,
	/** 1 << 1, privileged: member joins and leaves (guild-logs.ts). */
	GuildMembers: 2,
	/** 1 << 10: reactions in servers (starboard.ts). */
	GuildMessageReactions: 1024,
	/** 1 << 9: messages in servers, without the text (activity.ts). */
	GuildMessages: 512,
	/** 1 << 2: bans and the audit log (guild-logs.ts). */
	GuildModeration: 4,
	/** 1 << 15, privileged: the text of server messages (guild-logs.ts). */
	MessageContent: 32_768,
} as const;

/** Intents Discord refuses with 4014 unless switched on in the Developer Portal. */
export const PRIVILEGED_INTENTS: readonly number[] = [
	Intent.GuildMembers,
	256, // GUILD_PRESENCES, never asked for
	Intent.MessageContent,
];

/** Whether the intent sum `intents` holds the single intent bit `bit`. */
export const hasIntent = (intents: number, bit: number): boolean =>
	Math.floor(intents / bit) % 2 === 1;

/** The privileged intents in `intents`, as their bits. */
export const privilegedIn = (intents: number): number[] =>
	PRIVILEGED_INTENTS.filter((bit) => hasIntent(intents, bit));

/** The sum of several intents, each counted once (0 entries are skipped). */
export const sumIntents = (bits: readonly number[]): number =>
	[...new Set(bits)].reduce((sum, bit) => sum + bit, 0);
