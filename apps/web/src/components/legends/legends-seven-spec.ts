// One of the seven as the 3D stage draws them (@hype/tf-stage): their class
// in their team's colours, in the loadout they really wear, the weapon of
// their power in hand. The roster's up close view (legends-up-close.tsx) and
// the home page's hunt card (legends-hunt-card.tsx) draw the same merc.
import { type ClassCatalog, type MercSpec, outfitFor } from "@hype/tf-stage";

import type { SevenLegend } from "./legends-seven-data";

export function sevenSpec(
	catalog: ClassCatalog,
	legend: SevenLegend
): MercSpec {
	const picks = [...legend.weapons, ...legend.cosmetics].map((i) => i.pick);
	const outfit = outfitFor(catalog, picks, legend.held);
	return {
		cls: legend.cls,
		items: outfit.items,
		// The anim slot's stand pose (item2 for the Huntsman), as TF2 holds
		// that weapon; the slot only when it has none.
		pose: outfit.pose ?? outfit.held ?? legend.held,
		team: legend.team,
		unusual: legend.unusual,
	};
}
