// Defeat the 7 Legends on the game servers (titan-legends):
// - `legend:<legendId>` counters: a player's damage on an awake legend. The
//   player's own damage is `$inc`ed in the event transaction; the shared pool
//   is not (one document every server hits): a `LegendDelta` row is inserted
//   and folded after commit (services/legends/fold.ts), like the community
//   week. Per-hit and per-minute caps: the plugin and the counter prefix cap.
// - `legend.wave.lost`: the legend heals 2% of its pool (a negative delta).
// - `legend.killed`: the robot's health left at the kill comes off the pool,
//   credited to the killer.
// - `legend:do:<code>` counters: everything else a player does on any server
//   (a Titan Law code: kills, captures, healing, the weak points) hits the
//   target of the rotation's turn (#871), at the rate of the shared table
//   (@hype/contracts/legends-damage); a finished contract does too
//   (`dealFrontLegendDamage`, from the contracts handler). The community boss
//   fight of the update page.
// Everything is ignored while the `legendsHunt` flag is off, and for a legend
// that is not awake at the time of the event.
//
// The community fight (#775, @hype/contracts/legends-fight): play counts by
// the legend's phase and the vote's modifier, a robot kill takes a chunk of
// the bar, and what today's orders ask for is ticked (`LegendOrderTick`,
// folded by the `legends-fold` job).
//
// Each pool delta carries its kind, Law code, raw amount and source (server,
// map, mode; class, weapon and team when the plugin says) for the
// contribution ledger the fold writes (#870, services/legends/ledger.ts).
import {
	LEGEND_CLASSES,
	LEGEND_HEAL_SHARE,
	LEGEND_WEAK_POINT_BASE,
	type LegendClass,
	type LegendFightState,
	legendAwakeFrom,
	legendDamageRule,
	legendKillChunk,
	legendModifierOf,
	legendOrderCodes,
	legendOrderDay,
	legendPhaseOf,
	legendPlayDamage,
	legendWaveHeal,
	rotationTurnAt,
} from "@hype/contracts/legends-hunt";
import {
	type LegendLedgerKind,
	legendLedgerKindOf,
} from "@hype/contracts/legends-ledger";
import {
	LegendBossModel,
	LegendDamageModel,
	LegendDeltaModel,
	LegendHuntModel,
	LegendOrderTickModel,
	ProfileModel,
} from "@hype/db";

import { isFlagEnabled } from "../../core/flags";
import { legendFoldSoon } from "../../legends/fold";
import { isObjectId } from "../challenges-contracts/caps";
import type {
	CounterEntryInput,
	CounterWindow,
	EventCtx,
} from "../core/registry";
import type { ObjectId } from "../core/types";
import { type LegendPlayerDetail, legendSourceOf } from "./legends-source";

/** Boss fields every handler reads. */
const BOSS_FIELDS = {
	beatenAt: 1,
	className: 1,
	hunt: 1,
	maxHealth: 1,
	modifier: 1,
	phase: 1,
	robotHealth: 1,
	wakesAt: 1,
} as const;

interface BossRow {
	_id: ObjectId;
	beatenAt: Date | null;
	className: string | null;
	hunt: ObjectId;
	maxHealth: number;
	modifier?: string | null;
	phase?: string;
	robotHealth: number;
	wakesAt: Date;
}

interface AwakeBoss {
	_id: ObjectId;
	className: LegendClass | null;
	fight: LegendFightState;
	maxHealth: number;
	/** Order day of the event (whole days since the hunt's launch). */
	orderDay: number;
	robotHealth: number;
}

function awake(boss: BossRow, launchAt: Date, at: Date): AwakeBoss {
	return {
		_id: boss._id,
		className: LEGEND_CLASSES.find((c) => c === boss.className) ?? null,
		fight: {
			modifier: legendModifierOf(boss.modifier),
			phase: legendPhaseOf(boss.phase),
		},
		maxHealth: boss.maxHealth,
		orderDay: legendOrderDay(launchAt, at),
		robotHealth: boss.robotHealth,
	};
}

/** The boss when it is awake at the event's time, else null. */
async function awakeBoss(
	ctx: EventCtx,
	legendId: string | undefined
): Promise<AwakeBoss | null> {
	if (!isObjectId(legendId)) {
		return null;
	}
	const boss = await LegendBossModel.findById(legendId, BOSS_FIELDS, {
		session: ctx.session,
	}).lean<BossRow>();
	if (
		!boss ||
		boss.beatenAt ||
		legendAwakeFrom(boss.wakesAt) > ctx.occurredAt
	) {
		return null;
	}
	const hunt = await LegendHuntModel.findById(
		boss.hunt,
		{ endsAt: 1, launchAt: 1 },
		{ session: ctx.session }
	).lean<{ endsAt: Date; launchAt: Date }>();
	return hunt && hunt.endsAt > ctx.occurredAt
		? awake(boss, hunt.launchAt, ctx.occurredAt)
		: null;
}

/** Tick what today's orders of the boss ask for (folded by the job). */
async function tickOrders(
	ctx: EventCtx,
	boss: AwakeBoss,
	amounts: ReadonlyMap<string, number>
): Promise<void> {
	const wanted = new Set<string>(
		legendOrderCodes(String(boss._id), boss.orderDay)
	);
	const ticks = [...amounts]
		.filter(([code, amount]) => wanted.has(code) && amount > 0)
		.map(([code, amount]) => ({
			amount: Math.floor(amount),
			bossId: boss._id,
			code,
			day: boss.orderDay,
		}));
	if (ticks.length > 0) {
		await LegendOrderTickModel.insertMany(ticks, { session: ctx.session });
	}
}

/** Add to a player's own damage on a boss (the top 10 and the banner). */
async function addPlayerDamage(
	ctx: EventCtx,
	bossId: ObjectId,
	player: { steamId: string; userId: ObjectId },
	damage: number
): Promise<void> {
	await LegendDamageModel.updateOne(
		{ bossId, userId: player.userId },
		{ $inc: { damage }, $set: { steamId: player.steamId } },
		{ session: ctx.session, upsert: true }
	);
}

/** One pool change: its amount and what the ledger says about it. */
interface PoolPart {
	code: string | null;
	delta: number;
	kind: LegendLedgerKind;
	/** Raw amount behind it (kills, healing points, robot damage). */
	units: number;
}

/** Queue pool changes and fold them after commit. */
async function addPoolDelta(
	ctx: EventCtx,
	bossId: ObjectId,
	player: { steamId: string; userId: ObjectId } | null,
	parts: readonly PoolPart[],
	detail?: LegendPlayerDetail
): Promise<void> {
	const src = await legendSourceOf(ctx, detail);
	await LegendDeltaModel.create(
		parts.map((part) => ({
			...part,
			at: ctx.occurredAt,
			bossId,
			src,
			steamId: player?.steamId ?? null,
			userId: player?.userId ?? null,
		})),
		{ ordered: true, session: ctx.session }
	);
	const key = String(bossId);
	ctx.afterCommit(async () => {
		await legendFoldSoon(key);
	});
}

/**
 * The target at the event's time: the legend of the rotation's turn (#871,
 * `targetLegend` of the page) while it is awake, or null.
 */
async function frontBoss(ctx: EventCtx): Promise<AwakeBoss | null> {
	const hunt = await LegendHuntModel.findOne(
		{},
		{ endsAt: 1, launchAt: 1 },
		{ session: ctx.session }
	)
		.sort({ season: -1 })
		.lean<{ _id: ObjectId; endsAt: Date; launchAt: Date }>();
	if (!hunt || hunt.endsAt <= ctx.occurredAt) {
		return null;
	}
	const boss = await LegendBossModel.findOne(
		{
			beatenAt: null,
			hunt: hunt._id,
			slot: rotationTurnAt(ctx.occurredAt).slot,
		},
		BOSS_FIELDS,
		{ session: ctx.session }
	).lean<BossRow>();
	return boss && legendAwakeFrom(boss.wakesAt) <= ctx.occurredAt
		? awake(boss, hunt.launchAt, ctx.occurredAt)
		: null;
}

/** A Law code the game may report as `legend:do:<code>` (not the robot hit). */
export function isLegendPlayCode(code: string): boolean {
	const rule = legendDamageRule(code);
	if (rule) {
		return rule.origin === "game" && code !== "boss_damage";
	}
	return Object.hasOwn(LEGEND_WEAK_POINT_BASE, code);
}

/** Hit the front legend for the event's player; returns the damage dealt. */
async function hitFront(
	ctx: EventCtx,
	amounts: ReadonlyMap<string, number>
): Promise<number> {
	if (!(ctx.steamId && ctx.userId)) {
		return 0;
	}
	const boss = await frontBoss(ctx);
	if (!boss) {
		return 0;
	}
	let damage = 0;
	const parts: PoolPart[] = [];
	for (const [code, amount] of amounts) {
		const dealt = legendPlayDamage(code, amount, boss.className, boss.fight);
		damage += dealt;
		if (dealt > 0) {
			parts.push({
				code,
				delta: dealt,
				kind: legendLedgerKindOf(code),
				units: amount,
			});
		}
	}
	await tickOrders(ctx, boss, amounts);
	if (damage <= 0 || parts.length === 0) {
		return 0;
	}
	const player = { steamId: ctx.steamId, userId: ctx.userId };
	await addPlayerDamage(ctx, boss._id, player, damage);
	await addPoolDelta(ctx, boss._id, player, parts);
	return damage;
}

/**
 * Damage on the front legend for `amount` of a table code by the event's
 * player (a finished contract is `finish_contract`, 1). 0 while the flag is
 * off or no legend is awake.
 */
export async function dealFrontLegendDamage(
	ctx: EventCtx,
	code: string,
	amount: number
): Promise<number> {
	if (!(await isFlagEnabled("legendsHunt"))) {
		return 0;
	}
	return await hitFront(ctx, new Map([[code, amount]]));
}

/** `legend:<legendId>` and `legend:do:<code>` handler. */
export async function applyLegendCounters(
	ctx: EventCtx,
	entries: CounterEntryInput[],
	_window: CounterWindow
): Promise<{ ignored: string[] }> {
	const all = entries.map((e) => e.key);
	if (!(ctx.steamId && ctx.userId && (await isFlagEnabled("legendsHunt")))) {
		return { ignored: all };
	}
	const player = { steamId: ctx.steamId, userId: ctx.userId };
	const ignored: string[] = [];
	const play = new Map<string, number>();
	for (const entry of entries) {
		if (entry.parts[0] === "do") {
			const code = entry.parts[1] ?? "";
			if (entry.parts.length === 2 && isLegendPlayCode(code)) {
				play.set(code, (play.get(code) ?? 0) + Math.max(0, entry.delta));
			} else {
				ignored.push(entry.key);
			}
			continue;
		}
		const boss =
			entry.parts.length === 1
				? // biome-ignore lint/performance/noAwaitInLoops: one entry per awake legend in practice
					await awakeBoss(ctx, entry.parts[0])
				: null;
		const damage = Math.floor(entry.delta);
		if (!boss) {
			ignored.push(entry.key);
			continue;
		}
		if (damage <= 0) {
			continue;
		}
		await addPlayerDamage(ctx, boss._id, player, damage);
		await addPoolDelta(ctx, boss._id, player, [
			{ code: "boss_damage", delta: damage, kind: "damage", units: damage },
		]);
	}
	if (play.size > 0) {
		await hitFront(ctx, play);
	}
	return { ignored };
}

/** `legend.wave.lost`: the legend heals 2% of its pool (4% in its last stand). */
export async function applyLegendWaveLost(
	ctx: EventCtx,
	p: { legendId: string }
): Promise<{ healed: number }> {
	if (!(await isFlagEnabled("legendsHunt"))) {
		return { healed: 0 };
	}
	const boss = await awakeBoss(ctx, p.legendId);
	if (!boss) {
		return { healed: 0 };
	}
	const healed = legendWaveHeal(
		boss.maxHealth,
		LEGEND_HEAL_SHARE,
		boss.fight.phase
	);
	await addPoolDelta(ctx, boss._id, null, [
		{ code: "wave_lost", delta: -healed, kind: "heal", units: 1 },
	]);
	ctx.audit({ legendId: p.legendId });
	return { healed };
}

/**
 * `legend.killed`: the robot's health left comes off the pool, and the kill
 * chunk (0.2% of the bar, by phase and modifier), credited to the killer; it
 * ticks the robot order.
 */
export async function applyLegendKilled(
	ctx: EventCtx,
	p: { killer: string | null; legendId: string; remaining: number }
): Promise<{ credited: number }> {
	if (!(await isFlagEnabled("legendsHunt"))) {
		return { credited: 0 };
	}
	const boss = await awakeBoss(ctx, p.legendId);
	if (!boss) {
		return { credited: 0 };
	}
	await tickOrders(ctx, boss, new Map([["robot", 1]]));
	const credited =
		Math.max(0, Math.min(p.remaining, boss.robotHealth)) +
		legendKillChunk(boss.maxHealth, boss.fight);
	if (credited === 0) {
		return { credited };
	}
	const profile = p.killer
		? await ProfileModel.findOne(
				{ steamId: p.killer },
				{ steamId: 1, userId: 1 },
				{ session: ctx.session }
			).lean<{ steamId: string; userId?: ObjectId }>()
		: null;
	const killer =
		profile?.userId && p.killer
			? { steamId: p.killer, userId: profile.userId }
			: null;
	if (killer) {
		await addPlayerDamage(ctx, boss._id, killer, credited);
	}
	await addPoolDelta(ctx, boss._id, killer, [
		{ code: null, delta: credited, kind: "legendKill", units: 1 },
	]);
	ctx.audit({ killer: p.killer, legendId: p.legendId });
	return { credited };
}
