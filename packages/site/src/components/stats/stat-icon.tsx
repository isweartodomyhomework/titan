// A stat's icon (#1204): its glyph (stat-glyphs.tsx) on a soft chip in its
// group's colour. One colour per stats card, from the site's accent set
// (globals.css), so a card reads as one family and the colours carry
// meaning: yellow career, red combat, blue Mann vs. Machine and events, the
// titan blue for community, orange for the arcade.
import type { FeaturedStatGroup } from "@hype/contracts/featured-stats";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { StatGlyph, type StatGlyphName } from "./stat-glyphs";

export type StatTone = "blue" | "orange" | "red" | "titan" | "yellow";

const TONE: Record<StatTone, string> = {
	blue: "var(--accent-blue)",
	orange: "var(--accent-orange)",
	red: "var(--accent-red)",
	titan: "var(--accent-titan)",
	yellow: "var(--accent-yellow)",
};

/** Sets the tone for every icon inside (a whole stats card). */
export const toneStyle = (tone: StatTone) =>
	({ "--stat-c": TONE[tone] }) as CSSProperties;

/** The icon colour: deepened on a light page, lifted on a dark one. */
export const STAT_INK =
	"text-[color-mix(in_oklch,var(--stat-c)_68%,var(--foreground))] dark:text-[color-mix(in_oklch,var(--stat-c)_82%,var(--foreground))]";

/** The glyph on its chip. `tone` here overrides the card's. */
export function StatIcon({
	className,
	glyph,
	tone,
	children,
}: {
	className?: string;
	glyph: StatGlyphName;
	tone?: StatTone;
	/** Drawn in place of the glyph (the streak's fire). */
	children?: ReactNode;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-grid size-8 shrink-0 place-items-center rounded-lg bg-[color-mix(in_oklch,var(--stat-c)_17%,transparent)]",
				STAT_INK,
				className
			)}
			style={tone ? toneStyle(tone) : undefined}
		>
			{children ?? <StatGlyph className="size-[18px]" name={glyph} />}
		</span>
	);
}

export const GROUP_TONE: Record<FeaturedStatGroup, StatTone> = {
	Arcade: "orange",
	Career: "yellow",
	Collection: "orange",
	Combat: "red",
	Community: "titan",
	Dodgeball: "red",
	Events: "blue",
	"Mann vs. Machine": "blue",
	Progression: "yellow",
};

/** Each featured stat's glyph, by its key in @hype/contracts/featured-stats. */
export const FEATURED_GLYPH: Record<string, StatGlyphName> = {
	activityScore: "bolt",
	assists: "multiplayer",
	backstabs: "spy",
	battlepass: "ticket",
	cardCollector: "cards",
	coinflipLosses: "coinflip",
	coinflipWinRate: "coinflip",
	coinflipWins: "coinflip",
	commentLiked: "heart",
	commentLikes: "heart",
	comments: "chat",
	contracts: "clipboard",
	countryRank: "pin",
	credits: "coin",
	damage: "soldier",
	deaths: "tombstone",
	dodgeballRating: "pyro",
	dodgeballS1Rating: "pyro",
	dodgeballSeasonHigh: "trophy",
	dodgeballSpeed: "gauge",
	forumCommentLiked: "heart",
	forumCommentLikes: "heart",
	forumComments: "chat",
	forumThreadReactions: "smile",
	gems: "gem",
	giantsKilled: "tank",
	headshots: "headshot",
	healing: "medic",
	itemCollector: "items",
	jackpotWins: "moneybag",
	kdr: "sniper",
	killingCamp: "skull",
	kills: "skull",
	level: "chevrons",
	lifetimeLevel: "crown",
	lotteriesWon: "ticket",
	playtime: "clock",
	postLiked: "heart",
	postLikes: "heart",
	posts: "commentary",
	rank: "medal",
	regionRank: "globe",
	robotAssists: "engineer",
	robotDeaths: "tank",
	robotKills: "robot",
	roundsWon: "trophy",
	safesOpened: "safe",
	season: "calendar",
	streak: "pyro",
	subscribed: "bell",
	summerChallenge: "sun",
	threads: "forums",
	threadsReacted: "smile",
	threadsSubscribed: "bell",
	tourOfDestruction: "tank",
	xp: "achievements",
};

const CLASS_GLYPH: Record<string, StatGlyphName> = {
	demo: "demoman",
	demoman: "demoman",
	engi: "engineer",
	engineer: "engineer",
	heavy: "heavy",
	heavyweapons: "heavy",
	medic: "medic",
	pyro: "pyro",
	scout: "scout",
	sniper: "sniper",
	soldier: "soldier",
	spy: "spy",
};

/** A TF2 class's emblem from its name or key ("Soldier", "demoman"). */
export function classGlyph(name: string | null | undefined): StatGlyphName {
	const key = (name ?? "").toLowerCase().replace(/[^a-z]/g, "");
	return CLASS_GLYPH[key] ?? "multiplayer";
}
