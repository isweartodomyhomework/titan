import type { MeshPhysicalMaterial, Texture } from "three";

import type { CoinTeam } from "./coin-teams";

/** Gold finish (body colour, field and mark roughness, the dark mark). */
export const GOLD: {
	color: number;
	emboss: number;
	fieldRoughness: number;
	markRoughness: number;
	markTone: number;
	rimRoughness: number;
};
/** The lucky coin's green enamel. */
export const ENAMEL: {
	color: number;
	gloss: number;
	markRoughness: number;
	rgb: [number, number, number];
	roughness: number;
};
/** The coinflip coin's enamels, one per team. */
export const TEAM_ENAMEL: Record<CoinTeam, typeof ENAMEL>;

/** Draws a mark in white, centred in a `size` square, widened by `grow`. */
export type DrawMark = (
	ctx: CanvasRenderingContext2D,
	size: number,
	grow: number
) => void;

/** The gold of a coin that reflects `studio` (else the scene's own map). */
export function goldLook(studio?: Texture | null): {
	color: number;
	envMap: Texture | null;
	envMapIntensity: number;
	metalness: number;
};

/** One face: the mark struck in gold, plain or on `enamel`. */
export function faceMaterial(
	mapSize: number,
	drawMark: DrawMark,
	enamel: typeof ENAMEL | null,
	gold: ReturnType<typeof goldLook>
): MeshPhysicalMaterial;
