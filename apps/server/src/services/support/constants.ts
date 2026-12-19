// Static data ported from the legacy PHP pages (support.php, order.php,
// invoice.php, sponsorship.php, apply.php).

import type { StartupPlan } from "@hype/db";
import { SITE_ORIGIN } from "../../lib/site";
import { SITE_TRADE_URL } from "../commerce/constants";

/** Public site origin used in staff links (Discord embeds, RSS). */
export const SITE_URL = SITE_ORIGIN;

/**
 * Sponsored server terms. Prices are not stored here: they come live from
 * Alchemy's plan catalog (startups/prices.ts, titantf/titan#672).
 */
export const STARTUP_PLAN_INFO: Record<
	StartupPlan,
	{ months: number; itemId: string }
> = {
	Annually: { itemId: "startup_annually", months: 12 },
	Biannually: { itemId: "startup_biannually", months: 6 },
	Monthly: { itemId: "startup_monthly", months: 1 },
};

/** Renewal invoice item ids (legacy also used "startup_yearly" for annual). */
export const STARTUP_RENEWAL_ITEM_IDS = [
	"startup_monthly",
	"startup_biannually",
	"startup_annually",
	"startup_yearly",
] as const;

/** order.php region list. */
export const STARTUP_REGIONS = [
	"Tokyo, Japan",
	"Seoul, South Korea",
	"Singapore, Singapore",
	"Amsterdam, Netherlands",
	"Paris, France",
	"Frankfurt, Germany",
	"Nuremberg, Germany",
	"Falkenstein, Germany",
	"Helsinki, Finland",
	"London, United Kingdom",
	"Atlanta, United States",
	"New York (NJ), United States",
	"Chicago, United States",
	"Dallas, United States",
	"Los Angeles, United States",
	"Miami, United States",
	"Seattle, United States",
	"Silicon Valley, United States",
	"Toronto, Canada",
	"Sydney, Australia",
] as const;

/** order.php "servers we need your help to host". */
export const STARTUP_SUGGESTIONS = [
	{ name: "Hightower", note: "Stock or x10" },
	{ name: "2Fort", note: "Stock or x10" },
	{ name: "Turbine", note: "Stock or x10" },
	{ name: "Harvest", note: "Stock or x10" },
	{ name: "Dustbowl", note: "Stock or x10" },
	{ name: "Payload", note: "Stock or x10" },
	{ name: "Deathrun", note: "" },
	{ name: "Freak Fortress", note: "" },
	{ name: "Surf", note: "" },
	{ name: "Jump", note: "" },
	{ name: "Trade", note: "" },
] as const;

/** Unpaid invoices expire 10 days (864000 s) after issue; renewals are issued 10 days before due. */
export const INVOICE_WINDOW_MS = 864_000 * 1000;
/** Reminder window: 7 days (604800 s). */
export const REMINDER_WINDOW_MS = 604_800 * 1000;

/**
 * Manual payment channels (invoice.php / server.php). The Steam trade offer is
 * the SITE_TRADE_URL setting; null when unset, then only PayPal is offered.
 */
export const PAYMENT_CHANNELS = {
	paypalMe: "https://www.paypal.me/titantf",
	steamTradeOffer: SITE_TRADE_URL,
} as const;

/** Keys that cover a USD price at a key price in cents, rounded up. */
export function keysFor(cents: number, key: number | null): number | null {
	return key && cents > 0 ? Math.ceil(cents / key) : null;
}

/**
 * invoice.php pay block. `key` is the site key price in cents (null when
 * unset); keys cover the price at that rate, rounded up.
 */
export function payOptions(
	cents: number,
	key: number | null
): {
	keys: number | null;
	paypal: string;
	steam: string | null;
} {
	return {
		keys: keysFor(cents, key),
		paypal: `${PAYMENT_CHANNELS.paypalMe}/${(cents / 100).toFixed(2)}USD`,
		steam: PAYMENT_CHANNELS.steamTradeOffer,
	};
}

/** Legacy CalculateLevel(score) (one implementation: services/core/level). */
export { calculateLevel as levelFromScore } from "../core/level";

/** Text field limits from the legacy forms (maxlength 8000; "additional" 10000). */
export const MAX_TEXT = 8000;
export const MAX_LONG_TEXT = 10_000;
