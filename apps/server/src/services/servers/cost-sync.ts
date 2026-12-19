// Reads what the game servers cost this month from Azure Cost Management and
// stores it in `server_cost_months` (titantf/titan#954). Run by the
// server-cost-sync job; does nothing while the AZURE_COST_* settings are unset.
//
// Each machine is matched to the game servers whose address resolves to one
// of its public IPs, so a new server shows up in the breakdown on the next
// run without anyone tagging it.
import { GameServerModel, ServerCostMonthModel } from "@hype/db";

import { ensureRates, loadRates, toUsdCents } from "../commerce/fx-rates";
import {
	type AzureCostConfig,
	attributeCosts,
	azureCostConfig,
	readAzureCosts,
	type ScopeCost,
} from "./azure-cost";
import { startOfMonth } from "./format";
import { hostOf, ipOf } from "./geo-country";

/** "YYYY-MM" of a date, UTC. */
export const monthOf = (at: Date) => at.toISOString().slice(0, 7);

/** First and last moment of the UTC month of `now`. */
export function monthRange(now: Date): { end: Date; next: Date; start: Date } {
	const start = startOfMonth(now);
	const next = new Date(
		Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)
	);
	return { end: new Date(next.getTime() - 1), next, start };
}

/**
 * Month-end cost when Azure gives no forecast: the cost so far spread over
 * the days gone, times the days of the month.
 */
export function projectMonth(actual: number, now: Date): number {
	const { next, start } = monthRange(now);
	const gone = Math.max(1, (now.getTime() - start.getTime()) / 86_400_000);
	const days = (next.getTime() - start.getTime()) / 86_400_000;
	return (actual / Math.min(gone, days)) * days;
}

export interface CostMachine {
	/** Cost so far this month, major units of the billing currency. */
	cost: number;
	location: string;
	name: string;
	publicIps: string[];
	serverIds: string[];
}

export interface CostTotals {
	actual: number;
	currency: string;
	forecast: number;
	machines: CostMachine[];
	shared: number;
}

/** Adds up the scopes: cost so far, month-end forecast and cost per machine (major units). */
export function combineScopes(scopes: ScopeCost[], now: Date): CostTotals {
	const currencies = new Set(scopes.map((s) => s.currency).filter(Boolean));
	if (currencies.size > 1) {
		throw new Error(
			`Cost scopes bill in more than one currency: ${[...currencies].join(", ")}`
		);
	}
	let actual = 0;
	let forecast = 0;
	let shared = 0;
	const machines: CostMachine[] = [];
	for (const scope of scopes) {
		const spent = [...scope.byResource.values()].reduce((a, b) => a + b, 0);
		actual += spent;
		forecast += Math.max(spent, scope.forecast ?? projectMonth(spent, now));
		const split = attributeCosts(scope.byResource, scope.machines);
		shared += split.shared;
		for (const m of scope.machines) {
			machines.push({
				cost: split.machine.get(m.vmId) ?? 0,
				location: m.location,
				name: m.name,
				publicIps: m.publicIps,
				serverIds: [],
			});
		}
	}
	return {
		actual,
		currency: [...currencies][0] ?? "USD",
		forecast,
		machines,
		shared,
	};
}

/** Puts each enabled game server on the machine its address resolves to. */
export async function matchServers(machines: CostMachine[]): Promise<void> {
	const byIp = new Map<string, CostMachine>();
	for (const m of machines) {
		for (const ip of m.publicIps) {
			byIp.set(ip, m);
		}
	}
	if (byIp.size === 0) {
		return;
	}
	const servers = await GameServerModel.find({ enabled: true })
		.select("address")
		.lean<{ _id: unknown; address: string }[]>();
	const ips = await Promise.all(servers.map((s) => ipOf(hostOf(s.address))));
	servers.forEach((s, i) => {
		const machine = byIp.get(ips[i] ?? "");
		if (machine) {
			machine.serverIds.push(String(s._id));
		}
	});
}

/** Major units of `currency` → USD cents at today's stored rate, or null. */
async function usdConverter(
	currency: string,
	now: Date
): Promise<(major: number) => number> {
	const code = currency.toUpperCase();
	if (code === "USD") {
		return (major) => Math.round(major * 100);
	}
	await ensureRates([code], new Date(now.getTime() - 7 * 86_400_000), now);
	const book = await loadRates(now);
	const day = now.toISOString().slice(0, 10);
	if (toUsdCents(book, 100, code, day) === null) {
		throw new Error(`No exchange rate for ${code}`);
	}
	return (major) => toUsdCents(book, Math.round(major * 100), code, day) ?? 0;
}

export async function syncServerCosts(
	now = new Date(),
	config: AzureCostConfig | null = azureCostConfig()
): Promise<{ month?: string; servers?: number; skipped?: string }> {
	if (!config) {
		return { skipped: "Azure cost settings are not set" };
	}
	const range = monthRange(now);
	const totals = combineScopes(
		await readAzureCosts(config, { end: range.end, start: range.start }),
		now
	);
	await matchServers(totals.machines);
	const usd = await usdConverter(totals.currency, now);
	const month = monthOf(now);
	await ServerCostMonthModel.updateOne(
		{ month },
		{
			$set: {
				actualCents: usd(totals.actual),
				currency: "USD",
				fetchedAt: now,
				forecastCents: usd(totals.forecast),
				machines: totals.machines.map(({ cost, ...m }) => ({
					...m,
					cents: usd(cost),
				})),
				sharedCents: usd(totals.shared),
			},
		},
		{ upsert: true }
	);
	return {
		month,
		servers: totals.machines.reduce((n, m) => n + m.serverIds.length, 0),
	};
}
