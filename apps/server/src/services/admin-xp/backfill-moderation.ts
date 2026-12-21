// Admin XP backfill sources for moderation (#1202, ./backfill.ts): bans
// (website, in game and imported, with the live take-back rules for lifted
// ones), decided ban appeals, in-game kicks / mutes / gags / warnings and
// their undos (`admin.log`, kept 400 days), and time on game servers
// (`admin.presence`, kept 400 days). Every step uses the live hook's ledger
// key (./hooks-bans.ts, ./hooks-comms.ts, ./hooks-presence.ts).
import { ADMIN_XP_SERVER_TIME_BLOCK_MIN } from "@hype/contracts/admin-xp";
import {
	AdminXpEventModel,
	BanModel,
	BanReviewModel,
	GameEventModel,
	GameServerModel,
	mongoose,
} from "@hype/db";
import {
	ADMIN_PRESENCE_MIN_HUMANS,
	type AdminLogAction,
} from "@hype/game-contract";

import {
	type BackfillCollector,
	type BackfillCtx,
	type BackfillStep,
	grantStep,
	isStaffId,
	sinceFilter,
	takeBackStep,
} from "./backfill";
import { liftTakesBack } from "./hooks-bans";
import {
	commUndoTakesBack,
	GRANTS,
	latestCommGrant,
	targetKeys,
	UNDOES,
	type Undone,
	VERBS,
} from "./hooks-comms";
import { blockId, dayKey, SERVER_TIME_MAX_BLOCKS } from "./hooks-presence";
import { takeBackAdminXp } from "./ledger";

type ObjectId = mongoose.Types.ObjectId;

const BLOCK_SECONDS = ADMIN_XP_SERVER_TIME_BLOCK_MIN * 60;

const staffOids = (ctx: BackfillCtx) =>
	[...ctx.staff.keys()].map((id) => new mongoose.Types.ObjectId(id));

/** Game server id -> its name in the ledger (alias, else address). */
async function serverNames(): Promise<Map<string, string>> {
	const rows = await GameServerModel.find({}, { address: 1, alias: 1 }).lean<
		{ _id: ObjectId; address: string; alias?: string | null }[]
	>();
	return new Map(rows.map((r) => [String(r._id), r.alias || r.address]));
}

/** Ban id -> the game server an in-game ban came from (`admin.ban`). */
async function banServers(
	names: Map<string, string>
): Promise<Map<string, string>> {
	const rows = await GameEventModel.find(
		{
			class: "admin",
			"result.banId": { $type: "string" },
			status: "applied",
			type: "admin.ban",
		},
		{ "result.banId": 1, serverId: 1 }
	).lean<{ result?: { banId?: string }; serverId: ObjectId }[]>();
	const out = new Map<string, string>();
	for (const row of rows) {
		const name = names.get(String(row.serverId));
		if (row.result?.banId && name) {
			out.set(row.result.banId, name);
		}
	}
	return out;
}

interface BanRow {
	_id: ObjectId;
	bannedById: ObjectId;
	createdAt: Date;
	revokedAt?: Date | null;
	revokedById?: ObjectId | null;
	steamId: string;
	userId?: ObjectId | null;
}

/** "<SteamID64>|<ms>" of every case that lifted bans, at the lift time. */
async function reviewLifts(): Promise<Set<string>> {
	const rows = await BanReviewModel.find(
		{ decidedAt: { $ne: null }, outcome: "lifted" },
		{ decidedAt: 1, steamId: 1 }
	).lean<{ decidedAt: Date; steamId?: string | null }[]>();
	return new Set(
		rows.map((r) => `${r.steamId ?? ""}|${r.decidedAt.getTime()}`)
	);
}

/** Bans: pay the issuer; take back the ones the live lift rules would. */
export const collectBans: BackfillCollector = async (ctx) => {
	const [bans, lifts, names] = await Promise.all([
		BanModel.find(
			{ bannedById: { $in: staffOids(ctx) }, ...sinceFilter(ctx, "createdAt") },
			{
				bannedById: 1,
				createdAt: 1,
				revokedAt: 1,
				revokedById: 1,
				steamId: 1,
				userId: 1,
			}
		).lean<BanRow[]>(),
		reviewLifts(),
		serverNames(),
	]);
	const where = await banServers(names);
	const steps: BackfillStep[] = [];
	for (const ban of bans) {
		const id = String(ban._id);
		steps.push(
			grantStep({
				at: ban.createdAt,
				reason: `banned "${ban.steamId}"`,
				source: "ban",
				sourceId: id,
				target: { steamId: ban.steamId, userId: ban.userId ?? null },
				userId: ban.bannedById,
				where: where.get(id),
			})
		);
		if (!ban.revokedAt) {
			continue;
		}
		// An in-game unban lifts the actor's own bans and leaves revokedById unset.
		const reason = liftTakesBack(
			{ bannedById: ban.bannedById, createdAt: ban.createdAt, id },
			{
				byId: ban.revokedById ?? ban.bannedById,
				review: lifts.has(`${ban.steamId}|${ban.revokedAt.getTime()}`),
			},
			ban.revokedAt
		);
		if (reason) {
			steps.push(
				takeBackStep({ at: ban.revokedAt, reason, source: "ban", sourceId: id })
			);
		}
	}
	return steps;
};

interface CaseRow {
	_id: ObjectId;
	decidedAt: Date;
	decidedById?: ObjectId | null;
	outcome: "lifted" | "upheld";
	override?: boolean;
	playerName?: string;
	steamId?: string | null;
	userId: ObjectId;
	votes?: { voterId: ObjectId }[];
}

/** Decided appeals: each voter, and root when root decided it. */
export const collectAppeals: BackfillCollector = async (ctx) => {
	const cases = await BanReviewModel.find(
		{
			decidedAt: { $ne: null },
			outcome: { $in: ["lifted", "upheld"] },
			ticketNumber: { $ne: null },
			...sinceFilter(ctx, "decidedAt"),
		},
		{
			decidedAt: 1,
			decidedById: 1,
			outcome: 1,
			override: 1,
			playerName: 1,
			steamId: 1,
			userId: 1,
			"votes.voterId": 1,
		}
	).lean<CaseRow[]>();
	return cases.flatMap((c) => {
		const ids = new Set(
			[
				...(c.votes ?? []).map((v) => v.voterId),
				c.override ? c.decidedById : null,
			].flatMap((id) => (id ? [String(id)] : []))
		);
		return [...ids]
			.filter((id) => isStaffId(ctx, id))
			.map((id) =>
				grantStep({
					at: c.decidedAt,
					reason: `decided the ban appeal of ${c.playerName || "a player"} (${c.outcome})`,
					source: "appeal",
					sourceId: `${String(c._id)}:${id}`,
					target: { steamId: c.steamId ?? null, userId: c.userId },
					userId: id,
				})
			);
	});
};

interface LogRow {
	_id: ObjectId;
	occurredAt: Date;
	payload?: { action?: AdminLogAction | null; targetSteamId?: string | null };
	serverId: ObjectId;
	userId?: ObjectId | null;
}

/**
 * An in-game undo (unmute, ungag, unsilence): the live rule, once. A rerun
 * finds the take-back it wrote at that instant on that player and stops,
 * so it never reaches for an older grant.
 */
function undoStep(
	row: LogRow,
	steamId: string,
	sources: readonly Undone[],
	where: string
): BackfillStep {
	const at = row.occurredAt;
	const run = async () => {
		const keys = await targetKeys(steamId);
		let userId: string | undefined;
		let taken = 0;
		for (const source of sources) {
			// biome-ignore lint/performance/noAwaitInLoops: two lookups at most, in order
			const done = await AdminXpEventModel.exists({
				createdAt: at,
				kind: "revoke",
				source,
				target: { $in: keys },
			});
			const grant = done ? null : await latestCommGrant(source, at, keys);
			const reason = grant
				? commUndoTakesBack(grant, row.userId ?? null, at)
				: null;
			if (grant && reason) {
				const xp = await takeBackAdminXp({
					at,
					backfill: true,
					reason: `${source} ${reason} on ${where}`,
					source,
					sourceId: grant.sourceId,
				});
				if (xp > 0) {
					taken += xp;
					userId = String(grant.userId);
				}
			}
		}
		return userId
			? { status: "written" as const, userId, xp: -taken }
			: { status: "skipped" as const };
	};
	return { at, kind: "revoke", run, source: sources[0] ?? "mute" };
}

/** In-game kicks, mutes, gags, warnings and their undos (`admin.log`). */
export const collectComms: BackfillCollector = async (ctx) => {
	const actions = [...Object.keys(GRANTS), ...Object.keys(UNDOES)];
	const [rows, names] = await Promise.all([
		GameEventModel.find(
			{
				class: "admin",
				"payload.action": { $in: actions },
				"payload.kind": "action",
				"payload.targetSteamId": { $type: "string" },
				status: "applied",
				type: "admin.log",
				...sinceFilter(ctx, "occurredAt"),
			},
			{
				occurredAt: 1,
				"payload.action": 1,
				"payload.targetSteamId": 1,
				serverId: 1,
				userId: 1,
			}
		).lean<LogRow[]>(),
		serverNames(),
	]);
	const steps: BackfillStep[] = [];
	for (const row of rows) {
		const action = row.payload?.action;
		const steamId = row.payload?.targetSteamId;
		if (!(action && steamId)) {
			continue;
		}
		const where = names.get(String(row.serverId)) ?? "a game server";
		const undoes = UNDOES[action];
		if (undoes) {
			steps.push(undoStep(row, steamId, undoes, where));
			continue;
		}
		if (!isStaffId(ctx, row.userId)) {
			continue;
		}
		for (const source of GRANTS[action] ?? []) {
			steps.push(
				grantStep({
					at: row.occurredAt,
					reason: `${VERBS[source]} "${steamId}"`,
					source,
					sourceId: String(row._id),
					target: { steamId },
					userId: String(row.userId),
					where,
				})
			);
		}
	}
	return steps;
};

interface PresenceRow {
	active?: { seconds?: number; steamId?: string }[];
	occurredAt: Date;
	serverId: ObjectId;
}

/**
 * Time on game servers (`admin.presence`): per staff member and UTC day, a
 * `server_time` block each time their counted seconds pass another 30
 * minutes, at the report that completed it, up to the daily cap.
 */
export const collectServerTime: BackfillCollector = async (ctx) => {
	const names = await serverNames();
	const cursor = GameEventModel.aggregate<PresenceRow>([
		{
			$match: {
				class: "admin",
				"extra.active.0": { $exists: true },
				"extra.humans": { $gte: ADMIN_PRESENCE_MIN_HUMANS },
				status: "applied",
				type: "admin.presence",
				...sinceFilter(ctx, "occurredAt"),
			},
		},
		{ $project: { active: "$extra.active", occurredAt: 1, serverId: 1 } },
		{ $sort: { occurredAt: 1 } },
	])
		.allowDiskUse(true)
		.cursor();
	const days = new Map<string, { blocks: number; seconds: number }>();
	const steps: BackfillStep[] = [];
	for await (const row of cursor) {
		for (const entry of row.active ?? []) {
			const userId = entry.steamId && ctx.staffBySteamId.get(entry.steamId);
			if (!userId) {
				continue;
			}
			const key = `${userId}|${dayKey(row.occurredAt)}`;
			const day = days.get(key) ?? { blocks: 0, seconds: 0 };
			days.set(key, day);
			day.seconds += entry.seconds ?? 0;
			while (
				day.blocks < SERVER_TIME_MAX_BLOCKS &&
				day.seconds >= (day.blocks + 1) * BLOCK_SECONDS
			) {
				day.blocks += 1;
				steps.push(
					grantStep({
						at: row.occurredAt,
						reason: `${ADMIN_XP_SERVER_TIME_BLOCK_MIN} minutes active on game servers (${dayKey(row.occurredAt)}, block ${day.blocks})`,
						source: "server_time",
						sourceId: blockId(userId, row.occurredAt, day.blocks),
						userId,
						where: names.get(String(row.serverId)) ?? "a game server",
					})
				);
			}
		}
	}
	return steps;
};

export const MODERATION_COLLECTORS: readonly BackfillCollector[] = [
	collectBans,
	collectAppeals,
	collectComms,
	collectServerTime,
];
