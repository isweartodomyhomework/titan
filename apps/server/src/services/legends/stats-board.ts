// The Legends contribution ledger (#870), the pure part of the reads: a
// legend's board (one row per player, from one `$group` over its ledger),
// ranks, sorts, pages, a season's board merged from its legends, timeline
// and breakdown shaping, server labels and the CSV lines of the admin export.
// Everything here is plain data in, plain data out (stats-board.test.ts).
import {
	LEGEND_BREAKDOWN_MAX,
	LEGEND_LEDGER_CSV_COLUMNS,
	LEGEND_TIMELINE_MAX_POINTS,
	type LegendBoardSort,
	type LegendBreakdownRow,
	type LegendSortOrder,
	type LegendTimeline,
	type LegendTimelineUnit,
	legendShare,
} from "@hype/contracts/legends-stats";

/** A player's totals on a legend (or a season), as the `$group` gives them. */
export interface LegendBoardEntry {
	assists: number;
	damage: number;
	events: number;
	firstAt: Date;
	kills: number;
	lastAt: Date;
	legendKills: number;
	steamId: string;
	ubers: number;
}

export interface RankedEntry extends LegendBoardEntry {
	rank: number;
}

/**
 * The board by damage, most first (ties by SteamID so pages are stable):
 * players with no damage are left out, ties share a rank (1, 2, 2, 4).
 */
export function rankBoard(entries: readonly LegendBoardEntry[]): RankedEntry[] {
	const sorted = entries
		.filter((e) => e.damage > 0)
		.sort(
			(a, b) =>
				b.damage - a.damage ||
				(a.steamId < b.steamId ? -1 : Number(a.steamId > b.steamId))
		);
	const out: RankedEntry[] = [];
	for (const [i, e] of sorted.entries()) {
		const prev = out[i - 1];
		out.push({
			...e,
			rank: prev && prev.damage === e.damage ? prev.rank : i + 1,
		});
	}
	return out;
}

const sortValue = (e: RankedEntry, sort: LegendBoardSort): number =>
	sort === "lastAt" ? e.lastAt.getTime() : e[sort];

/** The ranked board in another order; ties keep the damage rank (pure). */
export function sortBoard(
	ranked: readonly RankedEntry[],
	sort: LegendBoardSort,
	order: LegendSortOrder
): RankedEntry[] {
	const dir = order === "asc" ? 1 : -1;
	return ranked
		.map((e, i) => ({ e, i }))
		.sort(
			(a, b) => dir * (sortValue(a.e, sort) - sortValue(b.e, sort)) || a.i - b.i
		)
		.map(({ e }) => e);
}

/** One page of a list (pure); `page` from 1. */
export function pageOf<T>(
	items: readonly T[],
	page: number,
	limit: number
): T[] {
	const start = (Math.max(1, page) - 1) * limit;
	return items.slice(start, start + limit);
}

/** A player's place on a ranked board, or null without damage on it. */
export function placeOf(
	ranked: readonly RankedEntry[],
	steamId: string
): { entry: RankedEntry; participants: number } | null {
	const entry = ranked.find((e) => e.steamId === steamId);
	return entry ? { entry, participants: ranked.length } : null;
}

/** Sum boards (a season's legends) into one board per player (pure). */
export function mergeBoards(
	boards: readonly (readonly LegendBoardEntry[])[]
): LegendBoardEntry[] {
	const out = new Map<string, LegendBoardEntry>();
	for (const board of boards) {
		for (const e of board) {
			const sum = out.get(e.steamId);
			if (!sum) {
				out.set(e.steamId, { ...e });
				continue;
			}
			sum.assists += e.assists;
			sum.damage += e.damage;
			sum.events += e.events;
			sum.kills += e.kills;
			sum.legendKills += e.legendKills;
			sum.ubers += e.ubers;
			if (e.firstAt < sum.firstAt) {
				sum.firstAt = e.firstAt;
			}
			if (e.lastAt > sum.lastAt) {
				sum.lastAt = e.lastAt;
			}
		}
	}
	return [...out.values()];
}

/** A timeline bucket as the aggregation gives it (newest first). */
export interface TimelineBucket {
	_id: Date;
	damage: number;
	events: number;
	healed?: number;
	orders?: number;
	players?: number;
}

/**
 * Timeline points oldest first from buckets fetched newest first with one
 * more than the cap (pure): the extra one only says older ones were cut.
 */
export function timelineOf(
	newestFirst: readonly TimelineBucket[],
	unit: LegendTimelineUnit,
	max: number = LEGEND_TIMELINE_MAX_POINTS
): LegendTimeline {
	return {
		points: newestFirst
			.slice(0, max)
			.reverse()
			.map((b) => ({
				at: b._id.toISOString(),
				damage: Math.floor(b.damage),
				events: Math.floor(b.events),
				healed: Math.floor(b.healed ?? 0),
				orders: Math.floor(b.orders ?? 0),
				players: Math.floor(b.players ?? 0),
			})),
		truncated: newestFirst.length > max,
		unit,
	};
}

/** A breakdown group as the aggregation gives it. */
export interface BreakdownGroup {
	_id: unknown;
	damage: number;
	events: number;
	lastAt?: Date;
	players?: number;
}

/**
 * Breakdown rows by damage, most first, at most `max` (pure). Shares are of
 * the whole breakdown, rows past the cap included. `label` names a key
 * (a server's label); the key itself otherwise, "Unknown" for null.
 */
export function breakdownOf<G extends BreakdownGroup>(
	groups: readonly G[],
	label: (key: string) => string = (key) => key,
	max: number = LEGEND_BREAKDOWN_MAX
): (LegendBreakdownRow & { group: G })[] {
	const total = groups.reduce((s, g) => s + Math.max(0, g.damage), 0);
	return [...groups]
		.sort((a, b) => b.damage - a.damage)
		.slice(0, max)
		.map((g) => {
			const key =
				g._id === null || g._id === undefined || g._id === ""
					? null
					: String(g._id);
			return {
				damage: Math.floor(g.damage),
				events: Math.floor(g.events),
				group: g,
				key,
				label: key === null ? "Unknown" : label(key),
				share: legendShare(g.damage, total),
			};
		});
}

/** What a server label is made from (a game_servers row, or a part of one). */
export interface ServerLabelInput {
	_id?: unknown;
	alias?: string | null;
	countryId?: string | null;
	legacyId?: unknown;
	region?: string | null;
}

/**
 * The server's name as the server list shows it ("titan.tf US | MvM"), else
 * `#12 (HK)` with its legacy number, else `#c991f7 (DE)` (the end of its id,
 * as the admin pages show it), with its country before the browser region
 * (which defaults to SEA for every server); "Server" when it is gone (pure).
 */
export function serverLabel(
	server: ServerLabelInput | null | undefined
): string {
	if (!server) {
		return "Server";
	}
	const alias = server.alias?.trim();
	if (alias) {
		return alias;
	}
	const id = serverNumber(server);
	const where = server.countryId?.trim() || server.region;
	return where ? `${id} (${where})` : id;
}

/** `#12`, `#c991f7` or "Server" (pure). */
function serverNumber(server: { _id?: unknown; legacyId?: unknown }): string {
	if (
		typeof server.legacyId === "number" ||
		(typeof server.legacyId === "string" && server.legacyId !== "")
	) {
		return `#${server.legacyId}`;
	}
	return server._id ? `#${String(server._id).slice(-6)}` : "Server";
}

const CSV_QUOTE_RE = /[",\r\n]/u;
/** Spreadsheet formula starts (CSV injection): text is prefixed with `'`. */
const CSV_FORMULA_RE = /^[=+\-@\t\r]/u;

/** One CSV cell (pure): numbers as they are, text quoted when needed. */
export function csvCell(value: unknown): string {
	if (value === null || value === undefined) {
		return "";
	}
	if (typeof value === "number") {
		return Number.isFinite(value) ? String(value) : "";
	}
	if (value instanceof Date) {
		return value.toISOString();
	}
	let text = String(value);
	if (CSV_FORMULA_RE.test(text)) {
		text = `'${text}`;
	}
	return CSV_QUOTE_RE.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** A ledger row as the export reads it. */
export interface LedgerCsvRow {
	amount?: number | null;
	className?: string | null;
	code?: string | null;
	events?: number | null;
	kind?: string | null;
	map?: string | null;
	minute?: Date | null;
	mode?: string | null;
	serverId?: unknown;
	steamId?: string | null;
	team?: string | null;
	units?: number | null;
	userId?: unknown;
	weapon?: string | null;
}

/** The export's header line, CRLF-terminated (RFC 4180). */
export const ledgerCsvHeader = (): string =>
	`${LEGEND_LEDGER_CSV_COLUMNS.join(",")}\r\n`;

/** One ledger row as a CSV line, CRLF-terminated (pure). */
export function ledgerCsvLine(row: LedgerCsvRow): string {
	const cells = LEGEND_LEDGER_CSV_COLUMNS.map((col) => {
		const v = row[col];
		return col === "serverId" || col === "userId"
			? csvCell(v ? String(v) : null)
			: csvCell(v);
	});
	return `${cells.join(",")}\r\n`;
}
