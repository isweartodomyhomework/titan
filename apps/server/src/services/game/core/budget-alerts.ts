// Budget alerts (ARCHITECTURE.md §9.2): one open `budgetExceeded` or
// `budgetWarning` alert per server, field and UTC hour. A value-flow breach
// also pages the admins in plain words (budget-text.ts, #1134): the server
// by name, what went over with the numbers, what happened to the event, and
// a link to that server's admin page. The token stays live (#825).
import { GameAlertModel } from "@hype/db";
import { BUDGET_WARN_FRACTION } from "@hype/game-contract";

import {
	type BudgetFate,
	type BudgetWindow,
	budgetExceededText,
	budgetWarningText,
} from "./budget-text";
import {
	type BudgetExceeded,
	type BudgetUsage,
	dailyLimit,
	hourOf,
	isValueFlow,
	notifyAdmins,
} from "./budgets";
import type { BudgetField, GameServerCtx, ObjectId } from "./types";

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
 * stays live, so they decide whether to suspend it. `fate`: what became of
 * the event that went over (held for replay, or refused on the spot).
 */
export async function alertBudgetExceeded(
	server: GameServerCtx,
	error: BudgetExceeded,
	now: Date,
	fate: BudgetFate
): Promise<void> {
	const { field } = error;
	const text = budgetExceededText(server, field, error.breach, fate);
	await openHourlyAlert(
		server._id,
		"budgetExceeded",
		field,
		now,
		text.message,
		isValueFlow(field)
			? () =>
					notifyAdmins({
						message: text.message,
						payload: {
							field,
							href: text.href,
							serverId: String(server._id),
						},
						title: text.title,
						type: "game.server.budgetExceeded",
					})
			: undefined
	);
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
		const crossedHour =
			hourAfter >= hourly * BUDGET_WARN_FRACTION &&
			hourAfter - v < hourly * BUDGET_WARN_FRACTION;
		const crossedDay =
			dayAfter >= daily * BUDGET_WARN_FRACTION &&
			dayAfter - v < daily * BUDGET_WARN_FRACTION;
		if (!(crossedHour || crossedDay) || hourly <= 0) {
			continue;
		}
		const window: BudgetWindow = crossedHour ? "hour" : "day";
		// biome-ignore lint/performance/noAwaitInLoops: rare, one alert per crossed field
		await openHourlyAlert(
			server._id,
			"budgetWarning",
			field,
			now,
			budgetWarningText(
				server,
				field,
				window,
				crossedHour ? hourAfter : dayAfter,
				crossedHour ? hourly : daily,
				Math.round(BUDGET_WARN_FRACTION * 100)
			)
		);
	}
}
