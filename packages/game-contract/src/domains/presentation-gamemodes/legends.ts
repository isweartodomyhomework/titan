// Defeat the 7 Legends (Return of the Legends season event). Seven legend
// bosses share one health pool each across every game server:
// - counter `legend:<legendId>`: damage a player dealt to an awake legend's
//   robot (each hit capped at 150, like titan-seasonal/boss.sp). Folded into
//   the pool after commit, like `community:<weekId>`;
// - `legend.wave.lost`: an MvM server lost a wave to the legend, which heals
//   2% of its pool (4% in its last stand);
// - `legend.killed`: a server killed the legend's robot; the rest of that
//   robot's health comes off the pool, credited to the killer;
// - `GET /legends` (game read): the awake legends with their loadout, power,
//   robot health and pool, polled by titan-legends.
// The roster is data (apps/server legends service); nothing here names a
// player. The website side is @hype/contracts/legends-hunt.
import { z } from "zod";

import { ObjectIdString, SteamId64 } from "../../common";
import { defineCounterPrefix, defineEvent } from "../../registry";

/** Most damage one hit scores (titan-seasonal/boss.sp MAX_BOSS_DAMAGE). */
export const LEGEND_HIT_CAP = 150;
/** Plausible damage per player and minute on one legend (10 capped hits a second). */
export const LEGEND_DAMAGE_PER_MINUTE = 90_000;
/** Largest robot a server may report as killed (the API's robot health bound). */
export const LEGEND_ROBOT_MAX = 200_000;

export const legendCounterPrefix = defineCounterPrefix({
	cap: {
		burst: LEGEND_DAMAGE_PER_MINUTE,
		perDay: LEGEND_DAMAGE_PER_MINUTE * 60 * 6,
		perMinute: LEGEND_DAMAGE_PER_MINUTE,
	},
	description:
		"`legend:<legendId>` — damage the player dealt to an awake legend's robot (each hit capped at 150 by the plugin). Added to the player's damage on that legend and, after commit, folded into the legend's shared pool; the hit that empties the pool is the final blow. Ignored for a legend that is asleep, beaten or past the season end, or while the `legendsHunt` flag is off. `legend:do:<code>` — how many times (or how much, for `heal` and `headshot_damage`) the player did a Titan Law code on any server; it hits the legend at the front at the rate of the shared damage table (@hype/contracts/legends-damage), doubled on its weak point, then by the legend's phase and vote modifier (@hype/contracts/legends-fight: armour takes a fifth off everything but the weak point, the weak point phase triples the weak point, Rally adds a quarter); it also counts toward the front legend's orders of the day. Codes outside the table and `boss_damage` (that is `legend:<legendId>`) are ignored.",
	domain: "presentation-gamemodes",
	examples: [
		"legend:65f1c0ffee0000000000abcd",
		"legend:do:kill",
		"legend:do:capture_point",
	],
	prefix: "legend",
});

export const legendWaveLost = defineEvent({
	class: "progress",
	description:
		"An MvM server lost a wave to an awake legend: the legend heals 2% of its pool (4% in its last stand; never above full). Ignored for a legend that is not awake.",
	domain: "presentation-gamemodes",
	emitters: ["titan-legends"],
	limits: { perServerPerMinute: 2 },
	payload: z.object({ legendId: ObjectIdString }),
	result: z.object({ healed: z.number().int() }),
	serverScoped: true,
	type: "legend.wave.lost",
});

export const legendKilled = defineEvent({
	class: "progress",
	description:
		"A server killed an awake legend's robot: the robot's health left at the kill (`remaining`, at most the legend's robot health) plus the kill chunk (0.2% of the pool, doubled in the last stand, tripled with Bounty) comes off the pool, credited to `killer` when the killer is present; it counts toward the robot order of the day. Ignored for a legend that is not awake.",
	domain: "presentation-gamemodes",
	emitters: ["titan-legends"],
	limits: { perServerPerMinute: 3 },
	payload: z.object({
		killer: SteamId64.nullable(),
		legendId: ObjectIdString,
		remaining: z.number().int().min(0).max(LEGEND_ROBOT_MAX),
	}),
	referencedPlayers: (p) => (p.killer ? [p.killer] : []),
	result: z.object({ credited: z.number().int() }),
	serverScoped: true,
	type: "legend.killed",
});

/* ------------------------------- game read -------------------------------- */

export const LegendGameItemSchema = z.object({
	defindex: z.number().int().nullable(),
	name: z.string(),
	/** Cosmetics only: paint as 0xRRGGBB, style index, unusual effect id (#860). */
	paint: z.number().int().nullable().optional(),
	style: z.number().int().nullable().optional(),
	unusual: z.number().int().nullable().optional(),
});

export const LegendGameSchema = z.object({
	/** Main class (`soldier`), or null while not known: the plugin skips it. */
	className: z.string().nullable(),
	cosmetics: z.array(LegendGameItemSchema),
	/** Pool left. */
	health: z.number().int(),
	id: z.string(),
	maxHealth: z.number().int(),
	/** The vote's winner in force (`bounty`, `rally`), or null while it is open. */
	modifier: z.string().nullable(),
	name: z.string(),
	numeral: z.string(),
	/** Phase of the fight (`armour`, `weakPoint`, `lastStand`), for the HUD. */
	phase: z.string(),
	/** The phase in a word ("Armour"), for the HUD. */
	phaseLabel: z.string(),
	/** Power key (`sentryNest`, `rocketJump`, ...; `none`). */
	power: z.string(),
	/** Health of one robot on a server. */
	robotHealth: z.number().int(),
	slot: z.number().int(),
	team: z.string(),
	weapons: z.array(LegendGameItemSchema),
});
export type LegendGame = z.infer<typeof LegendGameSchema>;

/** A line of the fight's news (a phase, an order, the vote, a final blow). */
export const LegendNewsGameSchema = z.object({
	/** Unix seconds it happened. */
	at: z.number().int(),
	/** Stable id: a server prints each line once. */
	id: z.string(),
	/** Plain text for chat. */
	text: z.string(),
});

/** A legend of the rotation, by slot. */
const LegendTurnGameSchema = z.object({
	name: z.string(),
	numeral: z.string(),
	slot: z.number().int(),
});

/**
 * The community fight's target (#871): the rotation gives each legend a turn
 * of 24/7 hours a day, I to VII on even UTC days and VII to I on odd ones.
 */
export const LegendTargetGameSchema = LegendTurnGameSchema.extend({
	/** The target is beaten: its turn runs on with no hits to land. */
	defeated: z.boolean(),
	/** Unix seconds the turn ends (the next one starts). */
	endsAt: z.number().int(),
	next: LegendTurnGameSchema,
	/** Today's turns (UTC), in order. */
	today: z.array(
		z.object({
			numeral: z.string(),
			slot: z.number().int(),
			/** Unix seconds. */
			startsAt: z.number().int(),
		})
	),
});

/** A legend's heal (#1002): servers print each `text` once, by `id`. */
export const LegendHealGameSchema = z.object({
	amount: z.number().int(),
	/** Unix seconds. */
	at: z.number().int(),
	id: z.string(),
	/** The legend's slot (1 to 7). */
	legend: z.number().int(),
	/** "Legend I · Jun healed 2,000 HP: missed order". */
	text: z.string(),
});

/** `GET /api/game/v1/legends`: the legends awake now (empty while the event is off). */
export const LegendsGameResponseSchema = z.object({
	/** Heals of the last 30 minutes, oldest first, at most 20. */
	heals: z.array(LegendHealGameSchema).optional(),
	legends: z.array(LegendGameSchema),
	/** News of the last 30 minutes, oldest first (servers print the new ones). */
	news: z.array(LegendNewsGameSchema),
	/** Unix seconds of this answer. */
	now: z.number().int(),
	/** The rotation's target now; null or absent while the event is off. */
	target: LegendTargetGameSchema.nullable().optional(),
});
export type LegendsGameResponse = z.infer<typeof LegendsGameResponseSchema>;
