// Sponsored server prices, read live from Alchemy's plan catalog
// (titantf/titan#672). Nothing is typed in here: the plan is the cheapest
// sellable Alchemy plan made for TF2 (Small today), a term costs the monthly
// price times its months (Alchemy has no term prices), and keys are the USD
// price over the site key price (#460), rounded up.
//
// Alchemy's catalog has no per-location prices yet (Alchemy-OSS/alchemy#106),
// so every region pays the Europe base price until it does.
import { DomainError } from "@hype/contracts/errors";
import { STARTUP_PLANS, type StartupPlan } from "@hype/db";
import { getStock } from "../../commerce/exchange";
import { type Env, panelOrigin } from "../../servers/hosts/targets";
import { keysFor, STARTUP_PLAN_INFO } from "../constants";

const PUBLIC_ALCHEMY_API = "https://alchemy-api.titan.tf";
const GAME = "tf2";
const TTL_MS = 5 * 60_000;
const TIMEOUT_MS = 5000;

/** The Alchemy plan a sponsored server runs on, with its monthly USD price. */
export interface HostingPlan {
	id: string;
	memoryMb: number;
	monthlyCents: number;
	name: string;
	vcpu: number;
}

interface CatalogPlan {
	id?: unknown;
	memoryMb?: unknown;
	name?: unknown;
	priceMonthlyCents?: unknown;
	recommendedFor?: unknown;
	sellable?: unknown;
	vcpu?: unknown;
}

let cached: { at: number; plan: HostingPlan } | null = null;
let pending: Promise<HostingPlan> | null = null;

const isCount = (v: unknown): v is number =>
	typeof v === "number" && Number.isFinite(v) && v > 0;

function toPlan(p: CatalogPlan): HostingPlan | null {
	const made =
		Array.isArray(p.recommendedFor) && p.recommendedFor.includes(GAME);
	if (!(p.sellable === true && made && typeof p.id === "string")) {
		return null;
	}
	if (!(isCount(p.priceMonthlyCents) && isCount(p.memoryMb))) {
		return null;
	}
	return {
		id: p.id,
		memoryMb: p.memoryMb,
		monthlyCents: Math.round(p.priceMonthlyCents),
		name: typeof p.name === "string" ? p.name : p.id,
		vcpu: isCount(p.vcpu) ? p.vcpu : 0,
	};
}

/** The cheapest sellable plan made for TF2, or null when the catalog has none. */
export function pickHostingPlan(catalog: unknown): HostingPlan | null {
	const plans = (catalog as { plans?: unknown } | null)?.plans;
	if (!Array.isArray(plans)) {
		return null;
	}
	const usable = plans
		.map((p) => toPlan(p as CatalogPlan))
		.filter((p): p is HostingPlan => p !== null);
	usable.sort((a, b) => a.monthlyCents - b.monthlyCents);
	return usable[0] ?? null;
}

async function fetchHostingPlan(): Promise<HostingPlan> {
	// Optional, like the other panel settings (servers/hosts/targets.ts).
	const env: Env = process.env;
	const origin = panelOrigin(env.ALCHEMY_API_URL) ?? PUBLIC_ALCHEMY_API;
	const res = await fetch(`${origin}/api/catalog`, {
		headers: { accept: "application/json" },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		throw new Error(`Alchemy catalog ${res.status}`);
	}
	const plan = pickHostingPlan(await res.json());
	if (!plan) {
		throw new Error("Alchemy catalog has no sellable TF2 plan");
	}
	return plan;
}

/** 503 while Alchemy's catalog has never been read. */
const pricesUnavailable = (cause: unknown) =>
	new DomainError(
		503,
		"PRICES_UNAVAILABLE",
		"Prices are not available right now. Please try again in a few minutes.",
		undefined,
		{ cause }
	);

/**
 * The live hosting plan, cached for five minutes. When Alchemy cannot be
 * reached the last good price stays; with none yet, ordering waits (503).
 */
export async function hostingPlan(now = Date.now()): Promise<HostingPlan> {
	if (cached && now - cached.at < TTL_MS) {
		return cached.plan;
	}
	pending ??= fetchHostingPlan()
		.then((plan) => {
			cached = { at: Date.now(), plan };
			return plan;
		})
		.finally(() => {
			pending = null;
		});
	try {
		return await pending;
	} catch (err) {
		if (cached) {
			return cached.plan;
		}
		throw pricesUnavailable(err);
	}
}

/** Tests: use this plan instead of asking Alchemy (null forgets it). */
export function rememberHostingPlan(plan: HostingPlan | null): void {
	cached = plan ? { at: Number.POSITIVE_INFINITY, plan } : null;
}

/** USD price of a term: the monthly plan price times its months. */
export function termCents(plan: HostingPlan, term: StartupPlan): number {
	return plan.monthlyCents * STARTUP_PLAN_INFO[term].months;
}

/** The site key price in cents (#460), or null when none is set. */
export async function keyCents(): Promise<number | null> {
	const price = (await getStock()).key.priceCents;
	return price > 0 ? price : null;
}

/** Every term with its live USD price and key count, for /startups/meta. */
export async function startupPrices() {
	const [plan, key] = await Promise.all([hostingPlan(), keyCents()]);
	return {
		hosting: plan,
		keyCents: key,
		plans: STARTUP_PLANS.map((id) => {
			const cents = termCents(plan, id);
			return { cents, id, keys: keysFor(cents, key), ...STARTUP_PLAN_INFO[id] };
		}),
	};
}
