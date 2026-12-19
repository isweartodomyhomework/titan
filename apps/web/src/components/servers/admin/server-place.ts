import type { StaffServerPlace } from "@hype/contracts/staff-server-place";

/**
 * The small line under a server's name in the staff lists: country, the region
 * when it says more than the country (DE · EU), then the address players
 * connect to unless the name already is that address. `note` ends it
 * ("hidden", "switched off").
 */
export function placeLine(
	place: Pick<StaffServerPlace, "address" | "countryId" | "name" | "region">,
	note?: string | null
): string {
	const parts: string[] = [];
	if (place.countryId) {
		parts.push(place.countryId);
	}
	if (place.region && place.region !== place.countryId) {
		parts.push(place.region);
	}
	if (place.address && place.address !== place.name) {
		parts.push(place.address);
	}
	if (note) {
		parts.push(note);
	}
	return parts.join(" · ");
}

/** The flag code of a server: its own flag, else its country's. */
export const placeFlag = (
	place: Pick<StaffServerPlace, "countryId" | "flagId">
): string => place.flagId || place.countryId.toLowerCase();
