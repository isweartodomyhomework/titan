/** Content page sections, from each pack's key (pure, unit tested). */

export type SectionId = "titan" | "modes" | "maps" | "pictures";

export const SECTIONS: { id: SectionId; title: string }[] = [
	{ id: "titan", title: "Titan" },
	{ id: "modes", title: "Game modes" },
	{ id: "maps", title: "Maps" },
	{ id: "pictures", title: "Pictures" },
];

/**
 * Pictures packs have their own section; of the rest, `mode-*` packs are game
 * modes, `maps-*` packs are maps and the others are Titan.
 */
export function packSection(key: string, target?: string): SectionId {
	if (target === "pictures") {
		return "pictures";
	}
	if (key.startsWith("mode-")) {
		return "modes";
	}
	if (key === "maps" || key.startsWith("maps-")) {
		return "maps";
	}
	return "titan";
}

/** Packs grouped in section order; sections without packs are left out. */
export function groupPacks<T extends { key: string; target?: string }>(
	packs: T[]
): { id: SectionId; packs: T[]; title: string }[] {
	return SECTIONS.map((section) => ({
		...section,
		packs: packs.filter((p) => packSection(p.key, p.target) === section.id),
	})).filter((section) => section.packs.length > 0);
}

/** The section's bulk button: Update all when every pack to get is an update. */
export function bulkLabel(toGet: { status: string }[]) {
	const updatesOnly =
		toGet.length > 0 && toGet.every((p) => p.status === "outdated");
	return `${updatesOnly ? "Update all" : "Install all"} (${toGet.length})`;
}
