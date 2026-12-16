// Pictures bundled in public/ as small webp, so the Downloads page shows
// them offline: a cover and a few screenshots per pack and per extra. Packs
// with no real art keep their icon (PackIcon); nothing is drawn in its place.

export interface Art {
	cover: string;
	shots: string[];
}

/** Packs with art in public/packs/<key>/, and how many shots each has. */
export const PACK_SHOTS: Record<string, number> = {
	core: 4,
	"maps-arena": 4,
	"maps-cp": 4,
	"maps-ctf": 1,
	"maps-koth": 4,
	"maps-mvm": 4,
	"maps-payload": 3,
	"maps-winter": 4,
	"mode-deathrun": 4,
	"mode-dodgeball": 2,
	"mode-jump": 1,
	"mode-mvm": 4,
	"mode-prophunt": 1,
	"mode-surf": 4,
	"mode-szf": 4,
	"mode-vsh": 4,
	"mode-zombie": 4,
};

export const artIn = (dir: string, shots: number): Art => ({
	cover: `${dir}/cover.webp`,
	shots: Array.from({ length: shots }, (_, i) => `${dir}/shots/${i + 1}.webp`),
});

/** The pack's cover and shots, or null when it has no real art. */
export function packArt(key: string): Art | null {
	const shots = PACK_SHOTS[key];
	return shots === undefined ? null : artIn(`/packs/${key}`, shots);
}
