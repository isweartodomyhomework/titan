// What the site draws over a 3D badge (titan#450 SPEC, "not baked"): the
// level number, a season rank medal's face and ring, the Titan 2 clasp's
// year. Plain 2D canvas painting in the 2D badges' own units, so the 3D
// badge says exactly what the SVG one does. No three.js here.

/** Pixels per site SVG unit on a decal's canvas. */
export const DECAL_PX = 10;

/** The font for decals: the site's display face (Mona Sans), heavy and wide. */
export interface DecalFont {
	/** A CSS font-family list, as `--font-display` holds it. */
	family: string;
}

/** What a season rank medal's face shows (season-rank-badge.tsx). */
export interface BadgeFace {
	/** Words under the face's ring, "SEASON 12". Not drawn when `small`. */
	bottom?: string;
	/**
	 * The month emblem (season-rank-art.tsx MonthEmblem), drawn as the 2D
	 * badge does: centred 27 units over the face's centre at 0.62 scale.
	 * A picture of the emblem's box, `EMBLEM_BOX` site units square.
	 */
	emblem?: CanvasImageSource | null;
	/** The metal's light, struck under the place. */
	hi: string;
	/** The metal's ink, the place itself. */
	ink: string;
	/** "#7". */
	place: string;
	/** The small badge: the place only, bigger, a little higher. */
	small: boolean;
	/** Words over the face's ring, "DECEMBER 2026". Not drawn when `small`. */
	top?: string;
}

/** The emblem picture's box, in site units, centred on the emblem. */
export const EMBLEM_BOX = 28;

function decalCanvas(w: number, h: number) {
	const canvas = document.createElement("canvas");
	canvas.width = Math.ceil(w * DECAL_PX);
	canvas.height = Math.ceil(h * DECAL_PX);
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return null;
	}
	ctx.scale(DECAL_PX, DECAL_PX);
	return { canvas, ctx };
}

function setFont(ctx: CanvasRenderingContext2D, font: DecalFont, size: number) {
	ctx.font = `800 ${size}px ${font.family}`;
	// Mona Sans' width axis: the models' own type is width 120%.
	if ("fontStretch" in ctx) {
		ctx.fontStretch = "expanded";
	}
}

function setSpacing(ctx: CanvasRenderingContext2D, units: number) {
	if ("letterSpacing" in ctx) {
		ctx.letterSpacing = `${units}px`;
	}
}

/**
 * The level number: white with a dark outline, its baseline centre at the
 * canvas's (`width / 2`, `baseline`). Sizes in site units.
 */
export function paintNumber(
	text: string,
	size: number,
	font: DecalFont,
	outline: string
) {
	const width = Math.max(48, size * text.length * 0.9 + 8);
	const height = size * 1.4;
	const baseline = size * 1.05;
	const decal = decalCanvas(width, height);
	if (!decal) {
		return null;
	}
	const { ctx } = decal;
	setFont(ctx, font, size);
	setSpacing(ctx, -0.3);
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.lineJoin = "round";
	ctx.lineWidth = 2.4;
	ctx.strokeStyle = outline;
	ctx.strokeText(text, width / 2, baseline);
	ctx.fillStyle = "#ffffff";
	ctx.fillText(text, width / 2, baseline);
	return { baseline, canvas: decal.canvas, height, width };
}

/**
 * The face of a season rank medal: the place, struck in ink over its light,
 * and the month emblem. Site units, the face's centre in the middle of a
 * `2 * radius` square, clipped to the face.
 */
export function paintFace(face: BadgeFace, font: DecalFont, radius: number) {
	const side = radius * 2;
	const decal = decalCanvas(side, side);
	if (!decal) {
		return null;
	}
	const { ctx } = decal;
	ctx.translate(radius, radius);
	ctx.beginPath();
	ctx.arc(0, 0, radius, 0, Math.PI * 2);
	ctx.clip();
	if (face.emblem && !face.small) {
		const box = EMBLEM_BOX * 0.62;
		ctx.drawImage(face.emblem, -box / 2, -27 - box / 2, box, box);
	}
	const sizes: Record<number, number> = { 2: 40, 3: 34 };
	const size = (sizes[face.place.length] ?? 27) * (face.small ? 1.15 : 1);
	setFont(ctx, font, size);
	setSpacing(ctx, -0.5);
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = face.hi;
	ctx.fillText(face.place, 0, face.small ? 1.5 : 6.5);
	ctx.fillStyle = face.ink;
	ctx.fillText(face.place, 0, face.small ? 0 : 5);
	return { canvas: decal.canvas, side };
}

/** One line of type round an arc: over the top, or under the bottom. */
function arcText(
	ctx: CanvasRenderingContext2D,
	text: string,
	radius: number,
	under: boolean
) {
	const spacing = 1.4;
	const widths = [...text].map((c) => ctx.measureText(c).width + spacing);
	const total = widths.reduce((a, b) => a + b, 0) - spacing;
	let run = 0;
	for (const [i, c] of [...text].entries()) {
		const mid = (run + (widths[i] ?? 0) / 2 - total / 2) / radius;
		run += widths[i] ?? 0;
		const a = under ? Math.PI / 2 - mid : -Math.PI / 2 + mid;
		ctx.save();
		ctx.translate(radius * Math.cos(a), radius * Math.sin(a));
		ctx.rotate(under ? a - Math.PI / 2 : a + Math.PI / 2);
		ctx.strokeText(c, 0, 0);
		ctx.fillText(c, 0, 0);
		ctx.restore();
	}
}

/**
 * The words round a season rank medal's ring: the month over the face (its
 * baseline on `topRadius`), the season under it (on `bottomRadius`, the
 * letters' tops toward the face). Site units, centred in a square of
 * `2 * (bottomRadius + 4)`.
 */
export function paintRing(
	face: BadgeFace,
	font: DecalFont,
	topRadius: number,
	bottomRadius: number
) {
	const half = bottomRadius + 4;
	const decal = decalCanvas(half * 2, half * 2);
	if (!decal) {
		return null;
	}
	const { ctx } = decal;
	ctx.translate(half, half);
	setFont(ctx, font, 10.5);
	setSpacing(ctx, 0);
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.lineJoin = "round";
	ctx.lineWidth = 2.4;
	ctx.strokeStyle = "rgb(0 0 0 / 0.38)";
	ctx.fillStyle = "#ffffff";
	if (face.top) {
		arcText(ctx, face.top, topRadius, false);
	}
	if (face.bottom) {
		arcText(ctx, face.bottom, bottomRadius, true);
	}
	return { canvas: decal.canvas, side: half * 2 };
}

/** The year on the Titan 2 clasp, `size` site units high, in `color`. */
export function paintClasp(text: string, font: DecalFont, color: string) {
	const size = 10;
	const width = Math.max(40, size * text.length * 0.9 + 6);
	const height = size * 1.4;
	const decal = decalCanvas(width, height);
	if (!decal) {
		return null;
	}
	const { ctx } = decal;
	setFont(ctx, font, size);
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = color;
	ctx.fillText(text, width / 2, height / 2);
	return { canvas: decal.canvas, height, size, width };
}

let probe: CanvasRenderingContext2D | null = null;

/**
 * Any CSS colour (oklch too) as sRGB 0-1, through the browser's own
 * conversion: a one-pixel canvas. Null when it is not a colour.
 */
export function cssColorRgb(css: string): [number, number, number] | null {
	if (!css) {
		return null;
	}
	probe ??= document
		.createElement("canvas")
		.getContext("2d", { willReadFrequently: true });
	if (!probe) {
		return null;
	}
	probe.canvas.width = 1;
	probe.canvas.height = 1;
	probe.clearRect(0, 0, 1, 1);
	probe.fillStyle = "#000000";
	probe.fillStyle = css;
	probe.fillRect(0, 0, 1, 1);
	const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
	return a === 0 ? null : [r / 255, g / 255, b / 255];
}
