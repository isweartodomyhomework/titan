import {
	compactCents,
	compactNumber,
	fullCents,
	fullNumber,
} from "@hype/contracts/number-format";

const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export function formatBytes(bytes: number): string {
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit += 1;
	}
	return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${UNITS[unit]}`;
}

/**
 * Counts, balances and scores, the same rule as titan.tf: "9,999", then
 * "12.3K", "4.5M", "1.2B" from 10,000 up (`@hype/contracts/number-format`).
 */
export const formatNumber = (value: number): string => compactNumber(value);

/** The exact count ("976,686,000"), for tooltips and confirmations. */
export const formatNumberFull = (value: number): string => fullNumber(value);

/**
 * Credits are stored in integer cents. Same as the website: "$435.65" below
 * $10K, then "$12.3K", "$976.6M".
 */
export const formatCredits = (cents: number): string => compactCents(cents);

/** The exact credits amount ("$976,686,000.00"), for tooltips. */
export const formatCreditsFull = (cents: number): string => fullCents(cents);
