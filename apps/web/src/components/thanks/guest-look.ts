// What each guest wears in the group photo (#1354): the class and cosmetics
// they wore on our servers nearest the gathering (GET /api/worn-look/
// players/:id, newest class first), with stock weapons. A guest with no
// stored look (Discord only, or a hidden look) stands as the class the
// attendee list gives them. Pure: no three.js.

import type {
	WornClassLook,
	WornItem,
	WornLooks,
} from "@hype/contracts/worn-look";
import type {
	CatalogEntry,
	ClassCatalog,
	ItemPick,
	TfClass,
} from "@hype/tf-stage";

export type Team = "red" | "blu";

/** The look worn nearest `at` (ms): the class they played that night. */
export function lookNear(
	worn: WornLooks | null | undefined,
	at: number
): WornClassLook | null {
	if (!worn || worn.hidden || worn.looks.length === 0) {
		return null;
	}
	let best: WornClassLook | null = null;
	let gap = Number.POSITIVE_INFINITY;
	for (const look of worn.looks) {
		const seen = Date.parse(String(look.seenAt));
		const away = Number.isNaN(seen) ? Number.MAX_VALUE : Math.abs(seen - at);
		if (away < gap) {
			gap = away;
			best = look;
		}
	}
	return best;
}

/** The style whose model the player wears, when the server sent none. */
function styleOf(entry: CatalogEntry, item: WornItem): number | undefined {
	if (item.style !== null) {
		return item.style;
	}
	const model = item.model?.toLowerCase();
	if (!model || model === entry.m?.toLowerCase()) {
		return;
	}
	const style = Object.entries(entry.st ?? {}).find(
		([, look]) => look.m?.toLowerCase() === model
	);
	return style ? Number(style[0]) : undefined;
}

/** The look's hats and miscs as the stage takes them; weapons stay stock. */
export function cosmeticsOf(
	catalog: ClassCatalog | null,
	look: WornClassLook
): ItemPick[] {
	if (!catalog) {
		return [];
	}
	return look.items.flatMap((item) => {
		const entry = catalog.items[String(item.def)];
		if (entry?.s !== "cosmetic") {
			return [];
		}
		const style = styleOf(entry, item);
		return [
			{
				defindex: item.def,
				...(item.paint === null ? {} : { paint: item.paint }),
				...(style === undefined ? {} : { style }),
			},
		];
	});
}

/** The Spy has no primary, so he stands and cheers with his revolver. */
export function standClip(cls: TfClass): string {
	return cls === "spy" ? "stand_secondary" : "stand_primary";
}

export function cheerClip(cls: TfClass): string {
	return cls === "spy" ? "cheer_secondary" : "cheer_primary";
}
