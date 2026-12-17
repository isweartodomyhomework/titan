/**
 * Ban lengths for the ban dialog: presets in minutes plus a custom number
 * of minutes, hours or days. The API takes `expiresInMinutes` (omitted for a
 * permanent ban) up to ten years.
 */

const HOUR = 60;
const DAY = 24 * HOUR;
/** Same cap as banInputSchema.expiresInMinutes. */
export const MAX_BAN_MINUTES = 3650 * DAY;

export const BAN_LENGTHS = [
	{ label: "Permanent", value: "0" },
	{ label: "1 hour", value: String(HOUR) },
	{ label: "1 day", value: String(DAY) },
	{ label: "3 days", value: String(3 * DAY) },
	{ label: "7 days", value: String(7 * DAY) },
	{ label: "30 days", value: String(30 * DAY) },
	{ label: "90 days", value: String(90 * DAY) },
	{ label: "1 year", value: String(365 * DAY) },
	{ label: "Custom", value: "custom" },
] as const;
export type BanLength = (typeof BAN_LENGTHS)[number]["value"];

export const BAN_UNITS = [
	{ label: "Minutes", value: "minutes" },
	{ label: "Hours", value: "hours" },
	{ label: "Days", value: "days" },
] as const;
export type BanUnit = (typeof BAN_UNITS)[number]["value"];

const UNIT_MINUTES: Record<BanUnit, number> = {
	days: DAY,
	hours: HOUR,
	minutes: 1,
};

function customMinutes(amount: string, unit: BanUnit): number | null {
	const n = Number(amount.trim());
	if (!(amount.trim() && Number.isInteger(n) && n > 0)) {
		return null;
	}
	return n * UNIT_MINUTES[unit];
}

/** Why a custom length cannot be saved, or null when it can. */
export function customLengthProblem(
	amount: string,
	unit: BanUnit
): string | null {
	const minutes = customMinutes(amount, unit);
	if (minutes === null) {
		return "Enter a whole number above 0.";
	}
	return minutes > MAX_BAN_MINUTES ? "A ban can last up to 10 years." : null;
}

/** Minutes to send, or null for a permanent ban (or a custom length not filled in). */
export function banMinutes(
	length: BanLength,
	amount: string,
	unit: BanUnit
): number | null {
	if (length === "custom") {
		return customMinutes(amount, unit);
	}
	return Number(length) || null;
}
