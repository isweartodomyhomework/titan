// The class portrait a player can wear as their avatar (#434): one of the
// nine TF2 class silhouettes on a TF2 paint, as a PNG the server draws, so
// every place that shows a picture (the site, the launcher, the app, Discord
// and mail) shows the same file. The art is the site's own
// (apps/web/public/avatars/class/<class>.svg, copied next to the server by
// apps/server/Dockerfile) in the tones of @hype/contracts/avatar-choice, the
// same look as the site's placeholder avatars. Drawn with resvg, as the
// birthday picture is (../email/hat-avatar-render.ts), and kept in memory:
// there are only 72 of them.

import {
	AVATAR_PICTURE_SIZE,
	type AvatarClass,
	type AvatarPaintId,
	avatarPaint,
} from "@hype/contracts/avatar-choice";

import {
	readPublicFile,
	resvgReady,
	SYMBOL,
	toPng,
} from "../email/hat-avatar-render";

const SIZE = AVATAR_PICTURE_SIZE;

/** The portrait as SVG: the silhouette in the paint's tones, filling the square. */
export function classPortraitSvg(
	silhouette: string,
	paintId: AvatarPaintId
): string {
	const paint = avatarPaint(paintId);
	if (!paint) {
		throw new Error(`Unknown paint ${paintId}`);
	}
	const match = SYMBOL.exec(silhouette);
	const paths = (match?.[2] ?? "")
		.replaceAll("var(--lit,currentColor)", paint.lit)
		.replaceAll("currentColor", paint.ink);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><defs><radialGradient id="paint" cx="50%" cy="36%" r="72%"><stop offset="0" stop-color="${paint.glow}"/><stop offset="0.55" stop-color="${paint.base}"/><stop offset="1" stop-color="${paint.edge}"/></radialGradient></defs><rect width="${SIZE}" height="${SIZE}" fill="url(#paint)"/><svg width="${SIZE}" height="${SIZE}" viewBox="${match?.[1] ?? "0 0 300 300"}">${paths}</svg></svg>`;
}

export interface PortraitDeps {
	/** Reads a file of apps/web/public (default: the copy next to the server). */
	readPublic?: (path: string) => Promise<Uint8Array>;
}

export function createClassPortraits(deps: PortraitDeps = {}) {
	const readPublic = deps.readPublic ?? readPublicFile;
	const pictures = new Map<string, Promise<Uint8Array>>();
	return {
		/** The PNG of this class on this paint (the route checks both names). */
		picture(tfClass: AvatarClass, paint: AvatarPaintId): Promise<Uint8Array> {
			const key = `${tfClass}/${paint}`;
			let png = pictures.get(key);
			if (!png) {
				png = Promise.all([
					readPublic(`avatars/class/${tfClass}.svg`),
					resvgReady(),
				]).then(([bytes]) =>
					toPng(classPortraitSvg(new TextDecoder().decode(bytes), paint))
				);
				// A failed read is tried again on the next request.
				png.catch(() => pictures.delete(key));
				pictures.set(key, png);
			}
			return png;
		},
	};
}

/** The process-wide portraits the route serves. */
export const classPortraits = createClassPortraits();
