// Legend loot (#863), the game side. The API rolls and grants everything;
// titan-legends only reports who hit a robot and shows what came back:
// - `legend.loot`: a server killed a legend's robot and reports the damage
//   each present player dealt to that robot (`life` names the robot, unique
//   on the server). The result lists each player's drops, styled for chat.
// - `GET /legend-loot/:legendId` (game read): the drops everyone got when
//   the legend was beaten (paid by the API after the final blow), for the
//   chat lines and the drop entity.
// The tables, floors, odds and caps are the API's (docs/game/LEGENDS.md).
import { z } from "zod";

import { ObjectIdString, SteamId64 } from "../../common";
import { defineEvent } from "../../registry";
import { LEGEND_ROBOT_MAX } from "./legends";

/** Most players one robot kill can report. */
export const LEGEND_LOOT_HITTERS_MAX = 64;

/** A robot's name on its server: letters, digits and `:_.-`. */
export const LEGEND_LIFE_RE = /^[A-Za-z0-9:_.-]{1,64}$/;

/** One drop, styled for chat: `hex` is the rarity colour as RRGGBB. */
export const LegendLootDropGameSchema = z.object({
	/** Credits (dollars) or gems; null for an item. */
	amount: z.number().nullable(),
	color: z.string(),
	hex: z.string(),
	itemId: z.string().nullable(),
	/** `credits` | `gems` | `card` | `crate` | `item`. */
	kind: z.string(),
	name: z.string(),
	/** Item rarity; null for currency. */
	quality: z.string().nullable(),
});

/** One player's drops. */
export const LegendLootPlayerGameSchema = z.object({
	damage: z.number().int(),
	drops: z.array(LegendLootDropGameSchema),
	rank: z.number().int(),
	steamId: z.string(),
	/** Plain chat line ("You got Rare Crate from Legend II: …"). */
	text: z.string(),
});

/** Why a reported player got nothing. */
export const LEGEND_LOOT_SKIPS = [
	"ABSENT",
	"CAP",
	"FLOOR",
	"GRANTED",
	"INACTIVE",
	"NO_PROFILE",
] as const;

export const legendLoot = defineEvent({
	class: "value",
	description:
		"A server killed a legend's robot (send it right after `legend.killed`): `hitters` is the damage each player dealt to that robot (`life`: the robot's id on this server, never reused). The API rolls the legend's loot table once per player with at least 5% of the robot's health (150 minimum), better odds for the top hitters, grants it through the reward kernel and returns each player's drops styled for chat. One drop per player and robot (a repeated `life` pays nothing), at most 3 robot drops per player, legend and UTC day; absent players, players under the floor and legends that are not awake (or beaten more than 30 minutes ago) are skipped with a reason. Ignored while the `legendsHunt` flag is off.",
	domain: "presentation-gamemodes",
	emitters: ["titan-legends"],
	limits: { perServerPerMinute: 3 },
	payload: z.object({
		hitters: z
			.array(
				z.object({
					damage: z.number().int().min(0).max(LEGEND_ROBOT_MAX),
					steamId: SteamId64,
				})
			)
			.min(1)
			.max(LEGEND_LOOT_HITTERS_MAX),
		legendId: ObjectIdString,
		life: z.string().regex(LEGEND_LIFE_RE),
	}),
	result: z.object({
		/** Robot drops a player can get from one legend per UTC day. */
		capPerDay: z.number().int(),
		/** Damage to this robot that earned a drop. */
		floor: z.number().int(),
		players: z.array(LegendLootPlayerGameSchema),
		skipped: z.array(
			z.object({ reason: z.enum(LEGEND_LOOT_SKIPS), steamId: z.string() })
		),
	}),
	serverScoped: true,
	type: "legend.loot",
});

/** `GET /api/game/v1/legend-loot/:legendId`: the defeat loot of a legend. */
export const LegendLootGameResponseSchema = z.object({
	beaten: z.boolean(),
	legendId: z.string(),
	name: z.string(),
	/** Best hitters first (at most 200); empty while it stands or before the payout ran. */
	players: z.array(LegendLootPlayerGameSchema),
});
export type LegendLootGameResponse = z.infer<
	typeof LegendLootGameResponseSchema
>;
