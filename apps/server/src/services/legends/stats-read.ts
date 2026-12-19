// The Legends contribution ledger (#870), the reads (routes/legends-stats.ts):
// a legend's statement (ledger rows, a cursor page), its full leaderboard (a
// numbered page, sortable), its stats (totals, breakdowns, a timeline, the
// final blow, the participants), a player's stats and the admin CSV export.
//
// A legend's board is one `$group` per player over its ledger, kept in memory
// for 30 s (10 min once it is beaten, when it can no longer change) and shared
// by the leaderboard, the stats' top 10 and every rank and percentile. Shapes
// and sorts are pure (stats-board.ts). A private profile shows as "A private
// player" everywhere but to its owner; their loot also hides when their items
// are private, as on the loot routes (#863).
import { plainPlayerName } from "@hype/contracts/colour-codes";
import { PRIVATE_PLAYER_NAME } from "@hype/contracts/item-history";
import { legendLedgerKind } from "@hype/contracts/legends-ledger";
import {
	LEGEND_STATS_TOP,
	LEGEND_TIMELINE_MAX_POINTS,
	type LegendBoard,
	type LegendBoardQuery,
	type LegendBoardRow,
	type LegendBossStats,
	type LegendLedgerEntry,
	type LegendLedgerPage,
	type LegendLedgerQuery,
	type LegendPlayerStats,
	type LegendPlayerStatsBody,
	type LegendPlayerStatsQuery,
	type LegendStatsPlayer,
	type LegendTimelineUnit,
	legendPercentile,
	legendShare,
} from "@hype/contracts/legends-stats";
import {
	GameServerModel,
	LegendBossModel,
	LegendLedgerModel,
	LegendLootModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { cursorFilter, cursorPage, cursorRange } from "@hype/db/lib/pagination";

import {
	hidesItems,
	PRIVACY_FIELDS,
	type PrivacySettings,
} from "../inventory/history-players";
import { latestHunt } from "./roster";
import {
	type BreakdownGroup,
	breakdownOf,
	type LedgerCsvRow,
	type LegendBoardEntry,
	ledgerCsvHeader,
	ledgerCsvLine,
	mergeBoards,
	pageOf,
	placeOf,
	type RankedEntry,
	rankBoard,
	serverLabel,
	sortBoard,
	type TimelineBucket,
	timelineOf,
} from "./stats-board";

type Id = mongoose.Types.ObjectId;

/**
 * Stages built from shared expression constants lose their literal types
 * (`-1` widens to number), so they are cast like economy-snapshot.ts does.
 */
const pipeline = (stages: unknown[]) => stages as mongoose.PipelineStage[];

/* ---------------------------------- legends --------------------------------- */

export interface StatsBoss {
	_id: Id;
	beatenAt: Date | null;
	finalBlow?: { steamId?: string | null } | null;
	maxHealth: number;
	name: string;
	season: number;
	slot: number;
}

const BOSS_FIELDS = {
	beatenAt: 1,
	finalBlow: 1,
	maxHealth: 1,
	name: 1,
	season: 1,
	slot: 1,
} as const;

/** The legend in `slot` of `season` (the latest hunt's by default), or null. */
export async function legendFor(
	slot: number,
	season?: number
): Promise<StatsBoss | null> {
	const s = season ?? (await latestHunt())?.season;
	if (!s) {
		return null;
	}
	return await LegendBossModel.findOne(
		{ season: s, slot },
		BOSS_FIELDS
	).lean<StatsBoss>();
}

const refOf = (boss: StatsBoss) => ({
	beaten: Boolean(boss.beatenAt),
	name: boss.name,
	season: boss.season,
	slot: boss.slot,
});

/* ----------------------------------- memo ----------------------------------- */

const MEMO_MAX = 200;
const memo = new Map<string, { expires: number; value: Promise<unknown> }>();

/** Keep a read for `ttlMs` in this process (concurrent callers share it). */
function remember<T>(
	key: string,
	ttlMs: number,
	load: () => Promise<T>
): Promise<T> {
	const now = Date.now();
	const hit = memo.get(key);
	if (hit && hit.expires > now) {
		return hit.value as Promise<T>;
	}
	if (memo.size >= MEMO_MAX) {
		for (const [k, v] of memo) {
			if (v.expires <= now) {
				memo.delete(k);
			}
		}
		if (memo.size >= MEMO_MAX) {
			memo.clear();
		}
	}
	const value = load();
	memo.set(key, { expires: now + ttlMs, value });
	value.catch(() => {
		if (memo.get(key)?.value === value) {
			memo.delete(key);
		}
	});
	return value;
}

/** A beaten legend's ledger no longer changes. */
const ttlOf = (boss: StatsBoss): number =>
	boss.beatenAt ? 10 * 60_000 : 30_000;

/* ----------------------------------- board ---------------------------------- */

// `$gt: null` holds only for a string (null and a missing field sort first).
const IS_PLAYER = { $gt: ["$steamId", null] };
const unitsOf = (kind: string) => ({
	$sum: { $cond: [{ $eq: ["$kind", kind] }, "$units", 0] },
});
const TALLY = {
	assists: unitsOf("assist"),
	events: { $sum: "$events" },
	firstAt: { $min: "$minute" },
	kills: unitsOf("kill"),
	lastAt: { $max: "$minute" },
	legendKills: unitsOf("legendKill"),
	ubers: unitsOf("uber"),
} as const;

type Tally = Omit<LegendBoardEntry, "steamId">;

async function loadBoard(bossId: Id): Promise<LegendBoardEntry[]> {
	const rows = await LegendLedgerModel.aggregate<Tally & { _id: string }>(
		pipeline([
			{ $match: { bossId, steamId: { $ne: null } } },
			{ $group: { _id: "$steamId", damage: { $sum: "$amount" }, ...TALLY } },
		])
	).allowDiskUse(true);
	return rows.map(({ _id, ...r }) => ({ ...r, steamId: _id }));
}

/** A legend's board ranked by damage (kept in memory, see the header). */
function rankedBoardOf(boss: StatsBoss): Promise<RankedEntry[]> {
	return remember(`board:${String(boss._id)}`, ttlOf(boss), async () =>
		rankBoard(await loadBoard(boss._id))
	);
}

const damageOf = (ranked: readonly RankedEntry[]): number =>
	ranked.reduce((s, e) => s + e.damage, 0);

/* ---------------------------------- players --------------------------------- */

interface ProfileLean {
	avatar?: string;
	name?: string;
	settings?: PrivacySettings | null;
	steamId: string;
	userId?: Id;
}

async function profilesOf(
	steamIds: Iterable<string | null | undefined>
): Promise<Map<string, ProfileLean>> {
	const ids = [...new Set([...steamIds].filter((s): s is string => !!s))];
	if (ids.length === 0) {
		return new Map();
	}
	const rows = await ProfileModel.find(
		{ steamId: { $in: ids } },
		{ avatar: 1, name: 1, steamId: 1, userId: 1, ...PRIVACY_FIELDS }
	).lean<ProfileLean[]>();
	return new Map(rows.map((p) => [p.steamId, p]));
}

const isOwn = (profile: ProfileLean | undefined, viewerId: string | null) =>
	Boolean(viewerId && profile?.userId && String(profile.userId) === viewerId);

const hidesProfile = (
	profile: ProfileLean | undefined,
	viewerId: string | null
) => Boolean(profile?.settings?.privateProfile) && !isOwn(profile, viewerId);

function playerView(
	steamId: string,
	profile: ProfileLean | undefined,
	viewerId: string | null = null
): LegendStatsPlayer {
	if (hidesProfile(profile, viewerId)) {
		return { avatar: "", name: PRIVATE_PLAYER_NAME, steamId: null };
	}
	return {
		avatar: profile?.avatar ?? "",
		name: plainPlayerName(profile?.name) || steamId,
		steamId,
	};
}

const int = (n: number | null | undefined) => Math.floor(n ?? 0);

function boardRowView(
	e: RankedEntry,
	total: number,
	profile: ProfileLean | undefined
): LegendBoardRow {
	return {
		assists: int(e.assists),
		damage: int(e.damage),
		events: int(e.events),
		firstAt: e.firstAt.toISOString(),
		kills: int(e.kills),
		lastAt: e.lastAt.toISOString(),
		legendKills: int(e.legendKills),
		player: playerView(e.steamId, profile),
		rank: e.rank,
		share: legendShare(e.damage, total),
		ubers: int(e.ubers),
	};
}

/* ---------------------------------- servers --------------------------------- */

interface ServerLean {
	_id: Id;
	legacyId?: unknown;
	region?: string;
}

async function serversOf(
	ids: Iterable<unknown>
): Promise<Map<string, ServerLean>> {
	const unique = new Map<string, Id>();
	for (const id of ids) {
		if (id) {
			unique.set(String(id), id as Id);
		}
	}
	if (unique.size === 0) {
		return new Map();
	}
	const rows = await GameServerModel.find(
		{ _id: { $in: [...unique.values()] } },
		{ legacyId: 1, region: 1 }
	).lean<ServerLean[]>();
	return new Map(rows.map((s) => [String(s._id), s]));
}

const serverRef = (id: string, servers: Map<string, ServerLean>) => {
	const server = servers.get(id);
	return { id, label: serverLabel(server), region: server?.region || null };
};

/* -------------------------------- leaderboard ------------------------------- */

/** `GET /stats/:slot/players`: the full board, a page, in any order. */
export async function legendBoard(
	slot: number,
	q: LegendBoardQuery
): Promise<LegendBoard | null> {
	const boss = await legendFor(slot, q.season);
	if (!boss) {
		return null;
	}
	const ranked = await rankedBoardOf(boss);
	const sorted =
		q.sort === "damage" && q.order === "desc"
			? ranked
			: sortBoard(ranked, q.sort, q.order);
	const rows = pageOf(sorted, q.page, q.limit);
	const profiles = await profilesOf(rows.map((r) => r.steamId));
	const total = damageOf(ranked);
	return {
		items: rows.map((r) => boardRowView(r, total, profiles.get(r.steamId))),
		legend: refOf(boss),
		limit: q.limit,
		order: q.order,
		page: q.page,
		pages: Math.max(1, Math.ceil(ranked.length / q.limit)),
		sort: q.sort,
		total: ranked.length,
	};
}

/* -------------------------------- legend stats ------------------------------ */

const bossBreakdown = (field: string) => [
	{ $match: { steamId: { $ne: null } } },
	{
		$group: {
			_id: { k: `$${field}`, s: "$steamId" },
			damage: { $sum: "$amount" },
			events: { $sum: "$events" },
		},
	},
	{
		$group: {
			_id: "$_id.k",
			damage: { $sum: "$damage" },
			events: { $sum: "$events" },
			players: { $sum: { $cond: [{ $gt: ["$damage", 0] }, 1, 0] } },
		},
	},
];

const HEALED = {
	$sum: {
		$cond: [{ $eq: ["$kind", "heal"] }, { $multiply: ["$amount", -1] }, 0],
	},
};
const ORDERS = {
	$sum: { $cond: [{ $eq: ["$kind", "order"] }, "$amount", 0] },
};
const PLAYER_DAMAGE = { $sum: { $cond: [IS_PLAYER, "$amount", 0] } };

const bossTimeline = (unit: LegendTimelineUnit) => [
	{
		$group: {
			_id: {
				s: "$steamId",
				t: { $dateTrunc: { date: "$minute", timezone: "UTC", unit } },
			},
			damage: PLAYER_DAMAGE,
			events: { $sum: "$events" },
			healed: HEALED,
			orders: ORDERS,
		},
	},
	{
		$group: {
			_id: "$_id.t",
			damage: { $sum: "$damage" },
			events: { $sum: "$events" },
			healed: { $sum: "$healed" },
			orders: { $sum: "$orders" },
			players: {
				$sum: {
					$cond: [
						{ $and: [{ $gt: ["$_id.s", null] }, { $gt: ["$damage", 0] }] },
						1,
						0,
					],
				},
			},
		},
	},
	{ $sort: { _id: -1 } },
	{ $limit: LEGEND_TIMELINE_MAX_POINTS + 1 },
];

interface BossFacet {
	byClass: BreakdownGroup[];
	byMap: BreakdownGroup[];
	byMode: BreakdownGroup[];
	byServer: BreakdownGroup[];
	byTeam: BreakdownGroup[];
	byWeapon: BreakdownGroup[];
	timeline: TimelineBucket[];
	totals: (Tally & { healed: number; orders: number })[];
}

const bossRows = (
	groups: readonly BreakdownGroup[],
	label?: (key: string) => string
) =>
	breakdownOf(groups, label).map(({ group, ...row }) => ({
		...row,
		players: int(group.players),
	}));

async function loadBossStats(
	boss: StatsBoss,
	unit: LegendTimelineUnit
): Promise<LegendBossStats> {
	const [[facet], ranked] = await Promise.all([
		LegendLedgerModel.aggregate<BossFacet>(
			pipeline([
				{ $match: { bossId: boss._id } },
				{
					$facet: {
						byClass: bossBreakdown("className"),
						byMap: bossBreakdown("map"),
						byMode: bossBreakdown("mode"),
						byServer: bossBreakdown("serverId"),
						byTeam: bossBreakdown("team"),
						byWeapon: bossBreakdown("weapon"),
						timeline: bossTimeline(unit),
						totals: [
							{
								$group: {
									_id: null,
									damage: PLAYER_DAMAGE,
									healed: HEALED,
									orders: ORDERS,
									...TALLY,
								},
							},
						],
					},
				},
			])
		).allowDiskUse(true),
		rankedBoardOf(boss),
	]);
	const top = ranked.slice(0, LEGEND_STATS_TOP);
	const finalBlowId = boss.finalBlow?.steamId ?? null;
	const [profiles, servers] = await Promise.all([
		profilesOf([...top.map((e) => e.steamId), finalBlowId]),
		serversOf((facet?.byServer ?? []).map((g) => g._id)),
	]);
	const totals = facet?.totals[0];
	const total = damageOf(ranked);
	return {
		...refOf(boss),
		beatenAt: boss.beatenAt?.toISOString() ?? null,
		byClass: bossRows(facet?.byClass ?? []),
		byMap: bossRows(facet?.byMap ?? []),
		byMode: bossRows(facet?.byMode ?? []),
		byServer: bossRows(facet?.byServer ?? [], (id) =>
			serverLabel(servers.get(id))
		),
		byTeam: bossRows(facet?.byTeam ?? []),
		byWeapon: bossRows(facet?.byWeapon ?? []),
		finalBlow: finalBlowId
			? playerView(finalBlowId, profiles.get(finalBlowId))
			: null,
		firstAt: totals?.firstAt?.toISOString() ?? null,
		lastAt: totals?.lastAt?.toISOString() ?? null,
		maxHealth: int(boss.maxHealth),
		participants: ranked.length,
		timeline: timelineOf(facet?.timeline ?? [], unit),
		top: top.map((e) => boardRowView(e, total, profiles.get(e.steamId))),
		totals: {
			assists: int(totals?.assists),
			damage: int(totals?.damage),
			events: int(totals?.events),
			healed: int(totals?.healed),
			kills: int(totals?.kills),
			legendKills: int(totals?.legendKills),
			orders: int(totals?.orders),
			ubers: int(totals?.ubers),
		},
	};
}

/** `GET /stats/:slot`: a legend's stats (kept in memory like its board). */
export async function legendBossStats(
	slot: number,
	q: { season?: number; unit: LegendTimelineUnit }
): Promise<LegendBossStats | null> {
	const boss = await legendFor(slot, q.season);
	if (!boss) {
		return null;
	}
	return await remember(
		`stats:${String(boss._id)}:${q.unit}`,
		ttlOf(boss),
		() => loadBossStats(boss, q.unit)
	);
}

/* ---------------------------------- ledger ---------------------------------- */

interface LedgerLean {
	_id: Id;
	amount: number;
	className?: string | null;
	code?: string | null;
	events?: number;
	kind?: string | null;
	map?: string | null;
	minute: Date;
	mode?: string | null;
	serverId?: Id | null;
	steamId?: string | null;
	team?: string | null;
	units?: number;
	userId?: Id | null;
	weapon?: string | null;
}

const LEDGER_FIELDS = {
	amount: 1,
	className: 1,
	code: 1,
	events: 1,
	kind: 1,
	map: 1,
	minute: 1,
	mode: 1,
	serverId: 1,
	steamId: 1,
	team: 1,
	units: 1,
	weapon: 1,
} as const;

const cents = (n: number) => Math.round(n * 100) / 100;

function entryView(
	d: LedgerLean,
	profiles: Map<string, ProfileLean>,
	servers: Map<string, ServerLean>,
	viewerId: string | null
): LegendLedgerEntry {
	return {
		amount: cents(d.amount),
		at: d.minute.toISOString(),
		className: d.className ?? null,
		code: d.code ?? null,
		events: int(d.events),
		id: String(d._id),
		kind: legendLedgerKind(d.kind, d.amount, Boolean(d.steamId)),
		map: d.map ?? null,
		mode: d.mode ?? null,
		player: d.steamId
			? playerView(d.steamId, profiles.get(d.steamId), viewerId)
			: null,
		server: d.serverId ? serverRef(String(d.serverId), servers) : null,
		team: d.team ?? null,
		units: cents(d.units ?? 0),
		weapon: d.weapon ?? null,
	};
}

/**
 * `GET /stats/:slot/ledger`: the legend's statement, newest minute first,
 * by player and kind when asked. A private player's own rows are empty to
 * everyone else.
 */
export async function legendLedger(
	slot: number,
	q: LegendLedgerQuery,
	viewerId: string | null
): Promise<LegendLedgerPage | null> {
	const boss = await legendFor(slot, q.season);
	if (!boss) {
		return null;
	}
	const legend = refOf(boss);
	if (q.steamId) {
		const profile = (await profilesOf([q.steamId])).get(q.steamId);
		if (hidesProfile(profile, viewerId)) {
			return {
				items: [],
				legend,
				nextCursor: null,
				...(q.cursor ? {} : { total: 0 }),
			};
		}
	}
	const base = {
		bossId: boss._id,
		...(q.steamId ? { steamId: q.steamId } : {}),
		...(q.kind ? { kind: q.kind } : {}),
	};
	const [docs, total] = await Promise.all([
		LegendLedgerModel.find(
			{
				...base,
				...cursorRange(q.cursor, "minute", -1),
				...cursorFilter(q.cursor, "minute", -1),
			},
			LEDGER_FIELDS
		)
			.sort({ minute: -1, _id: -1 })
			.limit(q.limit + 1)
			.lean<LedgerLean[]>(),
		q.cursor ? undefined : LegendLedgerModel.countDocuments(base),
	]);
	const page = cursorPage(docs, q.limit, (d) => ({ id: d._id, v: d.minute }));
	const [profiles, servers] = await Promise.all([
		profilesOf(page.items.map((d) => d.steamId)),
		serversOf(page.items.map((d) => d.serverId)),
	]);
	return {
		items: page.items.map((d) => entryView(d, profiles, servers, viewerId)),
		legend,
		nextCursor: page.nextCursor,
		...(total === undefined ? {} : { total }),
	};
}

/* ------------------------------- player stats ------------------------------- */

const playerBreakdown = (field: string) => [
	{
		$group: {
			_id: `$${field}`,
			damage: { $sum: "$amount" },
			events: { $sum: "$events" },
			lastAt: { $max: "$minute" },
		},
	},
];

interface PlayerFacet {
	bestMinutes: { _id: Id; at: Date; damage: number }[];
	byBoss: (Tally & { _id: Id; damage: number })[];
	classes: BreakdownGroup[];
	maps: BreakdownGroup[];
	servers: BreakdownGroup[];
	timeline: TimelineBucket[];
	weapons: BreakdownGroup[];
}

interface LootFacet {
	best: { at: Date; bossId: Id; damage: number }[];
	drops: { _id: string; amount: number; n: number }[];
	moments: { _id: string; n: number }[];
}

const plainRows = (groups: readonly BreakdownGroup[]) =>
	breakdownOf(groups).map(({ group: _, ...row }) => row);

/** The scope of a player's stats: its legends, or null for every legend. */
async function scopeOf(q: LegendPlayerStatsQuery): Promise<{
	bosses: StatsBoss[] | null;
	season: number | null;
	slot: number | null;
} | null> {
	if (q.slot) {
		const boss = await legendFor(q.slot, q.season);
		return boss
			? { bosses: [boss], season: boss.season, slot: boss.slot }
			: null;
	}
	if (q.season) {
		const bosses = await LegendBossModel.find(
			{ season: q.season },
			BOSS_FIELDS
		).lean<StatsBoss[]>();
		return bosses.length ? { bosses, season: q.season, slot: null } : null;
	}
	return { bosses: null, season: null, slot: null };
}

/** Rank among everyone over a season's legends (null without a season). */
async function seasonRankOf(
	steamId: string,
	season: number | null
): Promise<LegendPlayerStatsBody["season"]> {
	const s = season ?? (await latestHunt())?.season ?? null;
	if (s === null) {
		return null;
	}
	const bosses = await LegendBossModel.find({ season: s }, BOSS_FIELDS).lean<
		StatsBoss[]
	>();
	const merged = rankBoard(
		mergeBoards(await Promise.all(bosses.map((b) => rankedBoardOf(b))))
	);
	const place = placeOf(merged, steamId);
	const rank = place?.entry.rank ?? null;
	const pct = rank ? legendPercentile(rank, merged.length) : null;
	return {
		damage: int(place?.entry.damage),
		participants: merged.length,
		percentile: pct?.percentile ?? null,
		rank,
		season: s,
		topPercent: pct?.topPercent ?? null,
	};
}

const playerFacet = (unit: LegendTimelineUnit) => ({
	bestMinutes: [
		{
			$group: {
				_id: { b: "$bossId", m: "$minute" },
				damage: { $sum: "$amount" },
			},
		},
		{ $sort: { damage: -1 } },
		{
			$group: {
				_id: "$_id.b",
				at: { $first: "$_id.m" },
				damage: { $first: "$damage" },
			},
		},
	],
	byBoss: [
		{ $group: { _id: "$bossId", damage: { $sum: "$amount" }, ...TALLY } },
	],
	classes: playerBreakdown("className"),
	maps: playerBreakdown("map"),
	servers: playerBreakdown("serverId"),
	timeline: [
		{
			$group: {
				_id: { $dateTrunc: { date: "$minute", timezone: "UTC", unit } },
				damage: { $sum: "$amount" },
				events: { $sum: "$events" },
			},
		},
		{ $sort: { _id: -1 } },
		{ $limit: LEGEND_TIMELINE_MAX_POINTS + 1 },
	],
	weapons: playerBreakdown("weapon"),
});

const LOOT_FACET = {
	best: [
		{ $match: { moment: "robot" } },
		{ $sort: { damage: -1, createdAt: 1 } },
		{ $limit: 1 },
		{ $project: { at: "$createdAt", bossId: 1, damage: 1 } },
	],
	drops: [
		{ $unwind: "$drops" },
		{
			$group: {
				_id: "$drops.kind",
				amount: { $sum: { $ifNull: ["$drops.amount", 0] } },
				n: { $sum: 1 },
			},
		},
	],
	moments: [{ $group: { _id: "$moment", n: { $sum: 1 } } }],
};

type BossRow = PlayerFacet["byBoss"][number];
type PlayerLegend = LegendPlayerStatsBody["legends"][number];

/** A player's row on one legend, with their rank on its board. */
async function playerLegendOf(
	steamId: string,
	row: BossRow,
	boss: StatsBoss,
	best: PlayerFacet["bestMinutes"][number] | undefined
): Promise<PlayerLegend> {
	const ranked = await rankedBoardOf(boss);
	const rank = placeOf(ranked, steamId)?.entry.rank ?? null;
	const pct = rank ? legendPercentile(rank, ranked.length) : null;
	return {
		...refOf(boss),
		assists: int(row.assists),
		bestMinute: best
			? { at: best.at.toISOString(), damage: int(best.damage) }
			: null,
		damage: int(row.damage),
		events: int(row.events),
		finalBlow: boss.finalBlow?.steamId === steamId,
		firstAt: row.firstAt.toISOString(),
		kills: int(row.kills),
		lastAt: row.lastAt.toISOString(),
		legendKills: int(row.legendKills),
		participants: ranked.length,
		percentile: pct?.percentile ?? null,
		rank,
		share: legendShare(row.damage, damageOf(ranked)),
		topPercent: pct?.topPercent ?? null,
		ubers: int(row.ubers),
	};
}

/** The best minute over every legend in the scope. */
function bestMinuteOf(
	minutes: PlayerFacet["bestMinutes"],
	bossById: Map<string, StatsBoss>
): LegendPlayerStatsBody["bestMinute"] {
	let best: LegendPlayerStatsBody["bestMinute"] = null;
	for (const m of minutes) {
		const boss = bossById.get(String(m._id));
		if (boss && (best === null || m.damage > best.damage)) {
			best = {
				at: m.at.toISOString(),
				damage: int(m.damage),
				season: boss.season,
				slot: boss.slot,
			};
		}
	}
	return best;
}

function lootTallyOf(
	loot: LootFacet | undefined
): NonNullable<LegendPlayerStatsBody["loot"]> {
	const drops = new Map((loot?.drops ?? []).map((d) => [d._id, d]));
	const moments = new Map((loot?.moments ?? []).map((m) => [m._id, m.n]));
	const count = (kinds: string[]) =>
		kinds.reduce((s, k) => s + (drops.get(k)?.n ?? 0), 0);
	return {
		credits: cents((drops.get("credits")?.amount ?? 0) / 100),
		defeats: moments.get("defeat") ?? 0,
		drops: [...drops.values()].reduce((s, d) => s + d.n, 0),
		gems: int(drops.get("gems")?.amount),
		items: count(["card", "crate", "item"]),
		robots: moments.get("robot") ?? 0,
	};
}

function playerTotalsOf(byBoss: readonly BossRow[]) {
	const sum = (
		k: "assists" | "damage" | "events" | "kills" | "legendKills" | "ubers"
	) => int(byBoss.reduce((s, b) => s + b[k], 0));
	const times = byBoss.flatMap((b) => [
		b.firstAt.getTime(),
		b.lastAt.getTime(),
	]);
	return {
		firstAt: times.length ? new Date(Math.min(...times)).toISOString() : null,
		lastAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
		totals: {
			assists: sum("assists"),
			damage: sum("damage"),
			events: sum("events"),
			kills: sum("kills"),
			legendKills: sum("legendKills"),
			ubers: sum("ubers"),
		},
	};
}

async function loadPlayerBody(
	steamId: string,
	bossIds: Id[] | null,
	scopeSeason: number | null,
	unit: LegendTimelineUnit,
	showLoot: boolean
): Promise<LegendPlayerStatsBody> {
	const match = {
		steamId,
		...(bossIds ? { bossId: { $in: bossIds } } : {}),
	};
	const [[facet], [loot], season] = await Promise.all([
		LegendLedgerModel.aggregate<PlayerFacet>(
			pipeline([{ $match: match }, { $facet: playerFacet(unit) }])
		).allowDiskUse(true),
		LegendLootModel.aggregate<LootFacet>(
			pipeline([{ $match: match }, { $facet: LOOT_FACET }])
		),
		seasonRankOf(steamId, scopeSeason),
	]);
	const byBoss = facet?.byBoss ?? [];
	const minutes = facet?.bestMinutes ?? [];
	const robot = loot?.best[0];
	const [bosses, servers] = await Promise.all([
		LegendBossModel.find(
			{
				_id: {
					$in: [...byBoss.map((b) => b._id), ...(robot ? [robot.bossId] : [])],
				},
			},
			BOSS_FIELDS
		).lean<StatsBoss[]>(),
		serversOf((facet?.servers ?? []).map((g) => g._id)),
	]);
	const bossById = new Map(bosses.map((b) => [String(b._id), b]));
	const bestById = new Map(minutes.map((m) => [String(m._id), m]));
	const legends = await Promise.all(
		byBoss.flatMap((row) => {
			const boss = bossById.get(String(row._id));
			return boss
				? [playerLegendOf(steamId, row, boss, bestById.get(String(row._id)))]
				: [];
		})
	);
	legends.sort((a, b) => a.season - b.season || a.slot - b.slot);
	const robotBoss = robot ? bossById.get(String(robot.bossId)) : undefined;
	const classes = plainRows(facet?.classes ?? []);
	const weapons = plainRows(facet?.weapons ?? []);
	return {
		...playerTotalsOf(byBoss),
		bestMinute: bestMinuteOf(minutes, bossById),
		bestRobotLife:
			robot && robotBoss
				? {
						at: robot.at.toISOString(),
						damage: int(robot.damage),
						season: robotBoss.season,
						slot: robotBoss.slot,
					}
				: null,
		classes,
		favouriteClass: classes.find((c) => c.key !== null) ?? null,
		favouriteWeapon: weapons.find((w) => w.key !== null) ?? null,
		legends,
		loot: showLoot ? lootTallyOf(loot) : null,
		maps: plainRows(facet?.maps ?? []),
		season,
		servers: breakdownOf(facet?.servers ?? [], (id) =>
			serverLabel(servers.get(id))
		).map(({ group, ...row }) => ({
			...row,
			lastAt: (group.lastAt ?? new Date(0)).toISOString(),
		})),
		timeline: timelineOf(facet?.timeline ?? [], unit),
		weapons,
	};
}

/**
 * `GET /stats/players/:steamId`: a player's stats on every legend, a season
 * or one legend. Null when the season or legend asked for does not exist.
 */
export async function legendPlayerStats(
	steamId: string,
	q: LegendPlayerStatsQuery,
	viewerId: string | null
): Promise<LegendPlayerStats | null> {
	const [scope, profiles] = await Promise.all([
		scopeOf(q),
		profilesOf([steamId]),
	]);
	if (!scope) {
		return null;
	}
	const profile = profiles.get(steamId);
	const view = {
		player: playerView(steamId, profile, viewerId),
		scope: { season: scope.season, slot: scope.slot },
		steamId,
	};
	if (hidesProfile(profile, viewerId)) {
		return { ...view, hidden: true, stats: null };
	}
	const stats = await loadPlayerBody(
		steamId,
		scope.bosses ? scope.bosses.map((b) => b._id) : null,
		scope.season,
		q.unit ?? (scope.slot ? "hour" : "day"),
		!hidesItems(profile?.settings) || isOwn(profile, viewerId)
	);
	return { ...view, hidden: false, stats };
}

/* ------------------------------- admin export ------------------------------- */

const CSV_BATCH = 500;

/**
 * The admin export: every ledger row of a legend as CSV, oldest first,
 * streamed from a cursor (the walk of `{ bossId, minute: -1, _id: -1 }`
 * backwards), so a long fight never sits in memory.
 */
export function legendLedgerCsv(bossId: Id): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	const cursor = LegendLedgerModel.find(
		{ bossId },
		{ ...LEDGER_FIELDS, userId: 1 }
	)
		.sort({ minute: 1, _id: 1 })
		.lean<LedgerCsvRow>()
		.cursor({ batchSize: CSV_BATCH });
	let started = false;
	return new ReadableStream<Uint8Array>({
		async cancel() {
			await cursor.close();
		},
		async pull(controller) {
			let chunk = started ? "" : ledgerCsvHeader();
			started = true;
			for (let n = 0; n < CSV_BATCH; n += 1) {
				// biome-ignore lint/performance/noAwaitInLoops: a cursor yields one row at a time
				const row = (await cursor.next()) as LedgerCsvRow | null;
				if (!row) {
					if (chunk) {
						controller.enqueue(encoder.encode(chunk));
					}
					await cursor.close();
					controller.close();
					return;
				}
				chunk += ledgerCsvLine(row);
			}
			controller.enqueue(encoder.encode(chunk));
		},
	});
}
