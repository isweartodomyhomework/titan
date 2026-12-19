// Exchange rates of the day, stored, so money paid in another currency can be
// counted in US dollars at the rate of the day it was paid (titantf/titan#954).
//
// Rates come from the European Central Bank's daily reference rates through
// frankfurter.dev (free, no key) and are stored per ECB day in `fx_rates`.
// The ECB publishes on working days only, so a payment on a weekend uses the
// latest day before it. Nothing is fetched while every payment is in USD.
import { FxRateModel } from "@hype/db";

const FX_URL = "https://api.frankfurter.dev/v1";
const TIMEOUT_MS = 15_000;
const CODE_RE = /^[A-Z]{3}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" of a date, UTC. */
export const dayOf = (at: Date) => at.toISOString().slice(0, 10);

/** Stored rates: day → (currency → units per USD), days sorted ascending. */
export interface RateBook {
	days: string[];
	perUsd: Map<string, Map<string, number>>;
}

export async function loadRates(until: Date): Promise<RateBook> {
	// Two months of days covers a month of payments plus the days before it.
	const rows = await FxRateModel.find({ day: { $lte: dayOf(until) } })
		.sort({ day: -1 })
		.limit(62)
		.lean<{ day: string; perUsd?: Record<string, number> }[]>();
	const perUsd = new Map<string, Map<string, number>>();
	for (const row of rows) {
		perUsd.set(row.day, new Map(Object.entries(row.perUsd ?? {})));
	}
	return { days: [...perUsd.keys()].sort(), perUsd };
}

/** Units of `currency` per USD on `day` (or the latest stored day before). */
export function rateOn(
	book: RateBook,
	currency: string,
	day: string
): number | null {
	for (let i = book.days.length - 1; i >= 0; i -= 1) {
		const d = book.days[i] as string;
		if (d > day) {
			continue;
		}
		const rate = book.perUsd.get(d)?.get(currency);
		if (rate && rate > 0) {
			return rate;
		}
	}
	return null;
}

/** `cents` of `currency` in USD cents at the rate of `day`, or null with no rate. */
export function toUsdCents(
	book: RateBook,
	cents: number,
	currency: string,
	day: string
): number | null {
	const code = currency.toUpperCase();
	if (code === "USD") {
		return cents;
	}
	const rate = rateOn(book, code, day);
	return rate ? Math.round(cents / rate) : null;
}

/** Day → rates from a frankfurter reply (one day or a range). */
export function parseRates(body: unknown): Map<string, Record<string, number>> {
	const out = new Map<string, Record<string, number>>();
	if (!body || typeof body !== "object") {
		return out;
	}
	const { date, rates } = body as { date?: unknown; rates?: unknown };
	const add = (day: string, value: unknown) => {
		if (!(DAY_RE.test(day) && value && typeof value === "object")) {
			return;
		}
		const clean: Record<string, number> = {};
		for (const [code, rate] of Object.entries(value)) {
			if (CODE_RE.test(code) && typeof rate === "number" && rate > 0) {
				clean[code] = rate;
			}
		}
		if (Object.keys(clean).length > 0) {
			out.set(day, clean);
		}
	};
	if (typeof date === "string") {
		add(date, rates);
	} else if (rates && typeof rates === "object") {
		for (const [day, value] of Object.entries(rates)) {
			add(day, value);
		}
	}
	return out;
}

/**
 * Makes sure the days from `from` to today have rates for `currencies`
 * (upper-case codes, USD left out). Fetches the missing range once and
 * stores it; nothing is fetched when every needed rate is stored.
 */
export async function ensureRates(
	currencies: string[],
	from: Date,
	now = new Date()
): Promise<{ fetched: number; skipped?: string }> {
	const codes = [...new Set(currencies.map((c) => c.toUpperCase()))].filter(
		(c) => c !== "USD" && CODE_RE.test(c)
	);
	if (codes.length === 0) {
		return { fetched: 0, skipped: "every payment is in USD" };
	}
	const today = dayOf(now);
	const book = await loadRates(now);
	const latest = book.days.at(-1);
	const covered =
		latest === today &&
		codes.every((c) => rateOn(book, c, dayOf(from)) !== null) &&
		codes.every((c) => book.perUsd.get(today)?.has(c));
	if (covered) {
		return { fetched: 0, skipped: "rates already stored" };
	}
	const url = `${FX_URL}/${dayOf(from)}..${today}?base=USD&symbols=${codes.join(",")}`;
	const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!res.ok) {
		throw new Error(`Exchange rates request failed (${res.status})`);
	}
	const days = parseRates(await res.json());
	await Promise.all(
		[...days].map(([day, rates]) =>
			FxRateModel.updateOne(
				{ day },
				{
					$set: Object.fromEntries(
						Object.entries(rates).map(([code, rate]) => [
							`perUsd.${code}`,
							rate,
						])
					),
					$setOnInsert: { source: "ecb" },
				},
				{ upsert: true }
			)
		)
	);
	// The ECB has not published today yet: today counts at the latest day.
	return { fetched: days.size };
}
