import type { Legend } from "@hype/contracts/legends-hunt";

/** The legend's own art, else its class portrait (public/art/classes). */
export function legendPicture(
	legend: Pick<Legend, "art" | "className">
): string | null {
	if (legend.art) {
		return legend.art;
	}
	return legend.className ? `/art/classes/${legend.className}-red.webp` : null;
}
