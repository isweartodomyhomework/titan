// Value-flow budgets per server and UTC hour (ARCHITECTURE.md §9.2), also
// bound per rolling 24 h (`BUDGET_DAILY_HOURS` × the hourly limit). A limit
// of 0 forbids the flow entirely (everywhere: `budgetMeter` and the
// `newUsers` check). A breach rejects only the event whose own flow would go
// over the limit (`BUDGET_EXCEEDED`); every other event, value or not, keeps
// working, and the token is never suspended by a budget (#825: one purchase
// cut a public server off for four hours). The first breach of a field in an
// hour opens one `budgetExceeded` alert, and for a value flow it also pages
// the admins, who can suspend the token by hand. The flow of an applied event
// is added after commit (best effort `$inc`), and crossing
// `BUDGET_WARN_FRACTION` of a limit raises an admin alert.
import { adminRoleQuery } from "@hype/auth";
import {
	GameAlertModel,
	GameServerBudgetModel,
	GameServerModel,
	NotificationModel,
	UserModel,
} from "@hype/db";
import {
	BUDGET_DAILY_HOURS,
	BUDGET_WARN_FRACTION,
	type ServerBudgets,
} from "@hype/game-contract";

import { forgetServerTokens } from "../../servers/tokens";
import { GameRejection, isDuplicateKey } from "./errors";
import type { BudgetField, GameServerCtx, ObjectId } from "./types";

export const hourOf = (d: Date) =>
	new Date(Math.floor(d.getTime() / 3_600_000) * 3_600_000);

/** Usage of the current hour, plus the rolling 24 h sum in `daily`. */
export type BudgetUsage = Partial<ServerBudgets> & {
	daily?: Partial<ServerBudgets>;
};

const BUDGET_KEYS = [
	"battlepassXpOut",
	"creditsOutCents",
	"creditsSpentCents",
	"gemsOut",
	"itemsDestroyed",
	"itemsOut",
	"levelUps",
	"luckycoinsOut",
	"newUsers",
	"p2pTransfersCents",
	"tokensOut",
	"xpOut",
] as const satisfies readonly BudgetField[];

const DAY_HOURS = 24;

export async function currentUsage(
	serverId: ObjectId,
	now: Date
): Promise<BudgetUsage> {
	const hour = hourOf(now);
	const docs = await GameServerBudgetModel.find({
		hour: {
			$gt: new Date(hour.getTime() - DAY_HOURS * 3_600_000),
			$lte: hour,
		},
		serverId,
	}).lean<(Partial<ServerBudgets> & { hour: Date })[]>();
	const usage: BudgetUsage = {};
	const daily: Partial<ServerBudgets> = {};
	for (const doc of docs) {
		for (const k of BUDGET_KEYS) {
			const v = doc[k];
			if (typeof v !== "number") {
				continue;
			}
			daily[k] = (daily[k] ?? 0) + v;
			if (doc.hour.getTime() === hour.getTime()) {
				usage[k] = v;
			}
		}
	}
	usage.daily = daily;
	return usage;
}

/** Rolling 24 h limit of a field. */
export const dailyLimit = (server: GameServerCtx, field: BudgetField) =>
	server.budgets[field] * BUDGET_DAILY_HOURS;

/** A system notification to every admin (at most 50), best effort. */
async function notifyAdmins(note: {
	message: string;
	payload: Record<string, string>;
	title: string;
	type: string;
}): Promise<void> {
	const admins = await UserModel.find({ role: adminRoleQuery() })
		.select("_id")
		.limit(50)
		.lean();
	if (admins.length === 0) {
		return;
	}
	await NotificationModel.insertMany(
		admins.map((a) => ({
			category: "system",
			message: note.message,
			payload: { href: "/admin/servers/game-api", ...note.payload },
			recipientId: a._id,
			title: note.title,
			type: note.type,
		}))
	).catch(() => undefined);
}

/** Suspend a server token (an admin action) and alert admins. */
export async function suspendServer(
	serverId: ObjectId,
	reason: string,
	now = new Date()
): Promise<boolean> {
	const res = await GameServerModel.updateOne(
		{ _id: serverId, suspendedAt: null },
		{ $set: { suspendReason: reason, suspendedAt: now } }
	);
	if (res.modifiedCount === 0) {
		return false;
	}
	// Read requests may answer from the 5 s token cache: drop this server's
	// entries so a suspension holds on every route at once.
	forgetServerTokens(serverId);
	await GameAlertModel.create({
		data: { reason },
		kind: "suspended",
		message: `Game server token suspended: ${reason}`,
		serverId,
	}).catch(() => undefined);
	await notifyAdmins({
		message: `Server ${String(serverId)} was suspended: ${reason}`,
		payload: { reason, serverId: String(serverId) },
		title: "Game server suspended",
		type: "game.server.suspended",
	});
	return true;
}

/**
 * Lift a suspension and resolve the server's open `suspended` alerts, so the
 * admin list never shows a suspension that is over (#825). Also cleans up a
 * stale alert of a server that is no longer suspended.
 */
export async function unsuspendServer(
	serverId: string,
	now = new Date()
): Promise<boolean> {
	const res = await GameServerModel.updateOne(
		{ _id: serverId },
		{ $set: { suspendReason: "", suspendedAt: null } }
	);
	forgetServerTokens(serverId);
	if (res.matchedCount !== 1) {
		return false;
	}
	await GameAlertModel.updateMany(
		{ kind: "suspended", resolvedAt: null, serverId },
		{ $set: { resolvedAt: now } }
	);
	return true;
}

/**
 * Thrown by `ctx.budget` when a grant would breach an hourly budget. Only
 * the event is rejected. `drain` = false marks one event that is larger than
 * the whole limit on its own (a priced item above the hourly cap), which only
 * changes the message.
 */
export class BudgetExceeded extends GameRejection {
	readonly field: BudgetField;
	readonly drain: boolean;
	constructor(field: BudgetField, drain = true) {
		super(
			"BUDGET_EXCEEDED",
			drain
				? `Hourly ${field} budget exceeded`
				: `This event alone is larger than the hourly ${field} budget`
		);
		this.field = field;
		this.drain = drain;
	}
}

/** Fields whose breach pages the admins (every value flow; not `newUsers`). */
export const isValueFlow = (field: BudgetField) => field !== "newUsers";

/** Would `amount` more of `field` breach the hourly or rolling daily limit? 0 forbids. */
export function wouldBreach(
	server: GameServerCtx,
	usage: BudgetUsage,
	field: BudgetField,
	amount: number
): boolean {
	return (
		(usage[field] ?? 0) + amount > server.budgets[field] ||
		(usage.daily?.[field] ?? 0) + amount > dailyLimit(server, field)
	);
}

/**
 * One event whose own flow is above the hourly limit: no usage could make it
 * fit, so it is a price or size problem, not a drain. A limit of 0 forbids
 * the flow, and any use of it stays a drain.
 */
export const isOversize = (
	server: GameServerCtx,
	field: BudgetField,
	eventFlow: number
) => server.budgets[field] > 0 && eventFlow > server.budgets[field];

/**
 * Budget accounting for one event attempt: `add` throws `BudgetExceeded`
 * when usage + this event's flow would exceed a limit (a limit of 0 forbids
 * the flow entirely).
 */
export function budgetMeter(server: GameServerCtx, usage: BudgetUsage) {
	const flow: Partial<Record<BudgetField, number>> = {};
	return {
		add(field: BudgetField, amount: number) {
			if (!(Number.isFinite(amount) && amount > 0)) {
				return;
			}
			const next = (flow[field] ?? 0) + amount;
			if (wouldBreach(server, usage, field, next)) {
				throw new BudgetExceeded(field, !isOversize(server, field, next));
			}
			flow[field] = next;
		},
		flow,
	};
}

const openingAlerts = new Map<string, Promise<void>>();

/**
 * Open the (server, kind, field, hour) budget alert once. The upsert has no
 * unique index behind it, so concurrent player groups of one batch would
 * each insert a row: calls for the same key in this process share one
 * in-flight upsert.
 */
function openHourlyAlert(
	serverId: ObjectId,
	kind: "budgetExceeded" | "budgetWarning",
	field: BudgetField,
	now: Date,
	message: string,
	onOpened?: () => Promise<void>
): Promise<void> {
	const hour = hourOf(now);
	const key = `${String(serverId)}|${kind}|${field}|${hour}`;
	const inFlight = openingAlerts.get(key);
	if (inFlight) {
		return inFlight;
	}
	const run = GameAlertModel.updateOne(
		{
			"data.field": field,
			"data.hour": hour,
			kind,
			resolvedAt: null,
			serverId,
		},
		{ $setOnInsert: { message } },
		{ upsert: true }
	)
		.then(async (res) => {
			// Only the call that opened the alert runs the follow-up.
			if (res.upsertedCount > 0 && onOpened) {
				await onOpened();
			}
		})
		.catch(() => undefined)
		.finally(() => {
			openingAlerts.delete(key);
		});
	openingAlerts.set(key, run);
	return run;
}

/**
 * A budget breach: one open `budgetExceeded` alert per server, field and
 * hour. A value flow also pages the admins once for that hour; the token
 * stays live, so they decide whether to suspend it.
 */
export async function alertBudgetExceeded(
	serverId: ObjectId,
	field: BudgetField,
	now: Date
): Promise<void> {
	await openHourlyAlert(
		serverId,
		"budgetExceeded",
		field,
		now,
		`Budget ${field} exceeded; events that would go over it are rejected until the hour has room`,
		isValueFlow(field) ? () => pageBudgetExceeded(serverId, field) : undefined
	);
}

/** Tell the admins a value budget was breached; the server keeps running. */
function pageBudgetExceeded(
	serverId: ObjectId,
	field: BudgetField
): Promise<void> {
	return notifyAdmins({
		message: `Server ${String(serverId)} went over its hourly ${field} budget. Events that would go over it are rejected; the server keeps running.`,
		payload: { field, serverId: String(serverId) },
		title: "Game server over budget",
		type: "game.server.budgetExceeded",
	});
}

/**
 * After commit: alert admins (once per server, field and hour) when this
 * flow pushed a field past `BUDGET_WARN_FRACTION` of its hourly or daily limit.
 */
export async function warnBudget(
	server: GameServerCtx,
	usage: BudgetUsage,
	flow: Partial<Record<BudgetField, number>>,
	now: Date
): Promise<void> {
	for (const [k, v] of Object.entries(flow)) {
		const field = k as BudgetField;
		if (!(typeof v === "number" && v > 0)) {
			continue;
		}
		const hourly = server.budgets[field];
		const daily = dailyLimit(server, field);
		const hourAfter = (usage[field] ?? 0) + v;
		const dayAfter = (usage.daily?.[field] ?? 0) + v;
		const crossed =
			(hourAfter >= hourly * BUDGET_WARN_FRACTION &&
				hourAfter - v < hourly * BUDGET_WARN_FRACTION) ||
			(dayAfter >= daily * BUDGET_WARN_FRACTION &&
				dayAfter - v < daily * BUDGET_WARN_FRACTION);
		if (!crossed || hourly <= 0) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: rare, one alert per crossed field
		await openHourlyAlert(
			server._id,
			"budgetWarning",
			field,
			now,
			`Budget ${field} is above ${Math.round(BUDGET_WARN_FRACTION * 100)}% of its limit`
		);
	}
}

/**
 * Reserve `amount` of `field` atomically before an effect that is not part of
 * an event transaction (`newUsers`): concurrent player groups of one batch
 * can not overshoot the hourly limit. Throws `BudgetExceeded` (nothing kept)
 * when it does not fit; give it back with `releaseBudget` when the effect
 * does not happen.
 */
export async function reserveBudget(
	server: GameServerCtx,
	field: BudgetField,
	amount: number,
	now: Date
): Promise<void> {
	if (wouldBreach(server, await currentUsage(server._id, now), field, amount)) {
		throw new BudgetExceeded(field);
	}
	const filter = { hour: hourOf(now), serverId: server._id };
	const update = { $inc: { [field]: amount } };
	const options = {
		projection: { [field]: 1 },
		returnDocument: "after" as const,
	};
	const doc = await GameServerBudgetModel.findOneAndUpdate(filter, update, {
		...options,
		upsert: true,
	})
		.lean<Partial<ServerBudgets>>()
		.catch(async (error: unknown) => {
			if (!isDuplicateKey(error)) {
				throw error;
			}
			return await GameServerBudgetModel.findOneAndUpdate(
				filter,
				update,
				options
			).lean<Partial<ServerBudgets>>();
		});
	if ((doc?.[field] ?? amount) > server.budgets[field]) {
		await releaseBudget(server._id, field, amount, now);
		throw new BudgetExceeded(field);
	}
}

/** Give back a `reserveBudget` whose effect did not happen. */
export async function releaseBudget(
	serverId: ObjectId,
	field: BudgetField,
	amount: number,
	now: Date
): Promise<void> {
	await GameServerBudgetModel.updateOne(
		{ hour: hourOf(now), serverId },
		{ $inc: { [field]: -amount } }
	);
}

/** Add an applied event's value flow to the server's hour (after commit). */
export async function addBudgetUsage(
	serverId: ObjectId,
	flow: Partial<Record<BudgetField, number>>,
	now: Date
): Promise<void> {
	const inc: Record<string, number> = {};
	for (const [k, v] of Object.entries(flow)) {
		if (typeof v === "number" && v > 0) {
			inc[k] = v;
		}
	}
	if (Object.keys(inc).length === 0) {
		return;
	}
	await GameServerBudgetModel.updateOne(
		{ hour: hourOf(now), serverId },
		{ $inc: inc },
		{ upsert: true }
	).catch(async (error: unknown) => {
		if (isDuplicateKey(error)) {
			await GameServerBudgetModel.updateOne(
				{ hour: hourOf(now), serverId },
				{ $inc: inc }
			);
			return;
		}
		throw error;
	});
}
