import {
	TITAN_HAT_YEARS,
	titanBirthdayStart,
} from "@hype/contracts/flair-titan-birthday";

/**
 * Staging preview for Titan's birthday banner, like `?season=` for the
 * seasonal theme (seasonal-theme.ts). `?titan-birthday=2027` shows the banner
 * as it looks on 10 Nov 2027 for the rest of the tab; `?titan-birthday=auto`
 * ends it. Only the banner moves: hats and emails follow the real date on the
 * server (@hype/contracts/flair-titan-birthday).
 */
export const TITAN_BIRTHDAY_QUERY = "titan-birthday";
export const TITAN_BIRTHDAY_PREVIEW_KEY = "titan-birthday-preview";
export const TITAN_BIRTHDAY_AUTO = "auto";

const HOUR = 3_600_000;

/** A year with a hat, `auto`, or null for anything else. */
export function parseTitanBirthdayPreview(
	raw: string | null | undefined
): number | typeof TITAN_BIRTHDAY_AUTO | null {
	const value = raw?.trim().toLowerCase();
	if (!value) {
		return null;
	}
	if (value === TITAN_BIRTHDAY_AUTO) {
		return TITAN_BIRTHDAY_AUTO;
	}
	const year = Number(value);
	return TITAN_HAT_YEARS.includes(year) ? year : null;
}

/** The time the banner reads: noon UTC on the preview year's 10 Nov, else now. */
export function titanBirthdayPreviewNow(
	now: number,
	preview: number | null
): number {
	if (preview === null) {
		return now;
	}
	return titanBirthdayStart(preview) + 12 * HOUR;
}
