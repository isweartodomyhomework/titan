// What the game servers cost a month, priced from the public Azure Retail
// Prices API (./retail-prices.ts) for each machine's VM size, OS disk and
// region in ./game-machines.ts, and stored in `server_cost_months`
// (titantf/titan#954). Run daily by the server-cost-sync job and at each
// deploy; no Azure sign-in.
//
// Each machine is matched to the game servers whose address resolves to one
// of its public IPs, so the per-server lines follow the addresses.
import { GameServerModel, ServerCostMonthModel } from "@hype/db";
import { startOfMonth } from "./format";
import { GAME_MACHINES, type GameMachine } from "./game-machines";
import { hostOf, ipOf } from "./geo-country";
import {
	fetchDiskMonthly,
	fetchVmHourly,
	HOURS_PER_MONTH,
} from "./retail-prices";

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

/** Share of the UTC month of `now` that has gone (0 to 1). */
export function monthGone(now: Date): number {
	const { next, start } = monthRange(now);
	const gone =
		(now.getTime() - start.getTime()) / (next.getTime() - start.getTime());
	return Math.min(1, Math.max(0, gone));
}

export interface CostMachine {
	/** Monthly list price of the machine (VM and OS disk), US dollars. */
	cost: number;
	location: string;
	name: string;
	publicIps: string[];
	serverIds: string[];
}

/** Monthly price of a machine from its VM hourly and disk monthly prices. */
export const machineMonthly = (vmHourly: number, diskMonthly: number) =>
	vmHourly * HOURS_PER_MONTH + diskMonthly;

/** Prices every machine, asking the price list once per VM size and disk. */
export async function priceMachines(
	machines: readonly GameMachine[],
	prices = { disk: fetchDiskMonthly, vm: fetchVmHourly }
): Promise<CostMachine[]> {
	const asked = new Map<string, Promise<number>>();
	const once = (key: string, ask: () => Promise<number>) => {
		let price = asked.get(key);
		if (!price) {
			price = ask();
			asked.set(key, price);
		}
		return price;
	};
	return await Promise.all(
		machines.map(async (m) => {
			const [vm, disk] = await Promise.all([
				once(`vm ${m.region} ${m.size}`, () => prices.vm(m.region, m.size)),
				once(`disk ${m.region} ${m.disk.sku} ${m.disk.gb}`, () =>
					prices.disk(m.region, m.disk.sku, m.disk.gb)
				),
			]);
			return {
				cost: machineMonthly(vm, disk),
				location: m.region,
				name: m.name,
				publicIps: [...m.publicIps],
				serverIds: [],
			};
		})
	);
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

const cents = (usd: number) => Math.round(usd * 100);

export async function syncServerCosts(
	now = new Date(),
	machines: readonly GameMachine[] = GAME_MACHINES
): Promise<{
	machines: number;
	monthlyCents: number;
	month: string;
	servers: number;
}> {
	const priced = await priceMachines(machines);
	await matchServers(priced);
	const monthly = priced.reduce((sum, m) => sum + m.cost, 0);
	const month = monthOf(now);
	await ServerCostMonthModel.updateOne(
		{ month },
		{
			$set: {
				actualCents: cents(monthly * monthGone(now)),
				currency: "USD",
				fetchedAt: now,
				forecastCents: cents(monthly),
				machines: priced.map(({ cost, ...m }) => ({
					...m,
					cents: cents(cost),
				})),
				sharedCents: 0,
			},
		},
		{ upsert: true }
	);
	return {
		machines: priced.length,
		month,
		monthlyCents: cents(monthly),
		servers: priced.reduce((n, m) => n + m.serverIds.length, 0),
	};
}
