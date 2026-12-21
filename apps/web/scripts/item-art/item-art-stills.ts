// Browser side of the item-art scripts: one drawn item as the files it
// becomes. Shop tiles draw the 256px copy (titan#475, lib/art-src.ts), item
// pages and dialogs the 512px picture; item-art-write.ts puts each in place.

/** Key prefix of the 256px shop tile copy (public/art/items-256). */
export const THUMB_KEY = "items-256/";
const THUMB_PX = 256;

/** `name`.png (review), `name`.webp and its 256px copy, as data URLs. */
export function itemStills(
	name: string,
	still: HTMLCanvasElement
): Record<string, string> {
	const thumb = document.createElement("canvas");
	thumb.width = THUMB_PX;
	thumb.height = Math.round((still.height * THUMB_PX) / still.width);
	const ctx = thumb.getContext("2d");
	if (!ctx) {
		throw new Error("no 2D canvas for the 256px copy");
	}
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(still, 0, 0, thumb.width, thumb.height);
	return {
		[`${name}.png`]: still.toDataURL("image/png"),
		[`${name}.webp`]: still.toDataURL("image/webp", 0.9),
		[`${THUMB_KEY}${name}.webp`]: thumb.toDataURL("image/webp", 0.9),
	};
}
