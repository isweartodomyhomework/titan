import {
	LUNAR_NEW_YEAR_YEARS,
	lunarNewYearStart,
} from "@hype/contracts/lunar-new-year";

/**
 * Staging preview for the Lunar New Year red packet banner, like
 * `?titan-birthday=` (titan-birthday-preview.ts). `?lunar-new-year=2027`
 * shows the banner as it looks on New Year's Day 2027 for the rest of the
 * tab; `?lunar-new-year=auto` ends it. Only the banner moves: the claim
 * follows the real date on the server, so the preview's button is off.
 */
export const LUNAR_NEW_YEAR_QUERY = "lunar-new-year";
export const LUNAR_NEW_YEAR_PREVIEW_KEY = "lunar-new-year-preview";
export const LUNAR_NEW_YEAR_AUTO = "auto";

const HOUR = 3_600_000;

/** A year with a date, `auto`, or null for anything else. */
export function parseLunarNewYearPreview(
	raw: string | null | undefined
): number | typeof LUNAR_NEW_YEAR_AUTO | null {
	const value = raw?.trim().toLowerCase();
	if (!value) {
		return null;
	}
	if (value === LUNAR_NEW_YEAR_AUTO) {
		return LUNAR_NEW_YEAR_AUTO;
	}
	const year = Number(value);
	return LUNAR_NEW_YEAR_YEARS.includes(year) ? year : null;
}

/**
 * The time the banner reads: noon UTC on the preview year's New Year's Day,
 * else now.
 */
export function lunarNewYearPreviewNow(
	now: number,
	preview: number | null
): number {
	const start = preview === null ? null : lunarNewYearStart(preview);
	return start === null ? now : start + 12 * HOUR;
}
