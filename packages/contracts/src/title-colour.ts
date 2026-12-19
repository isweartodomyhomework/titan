// Title colours in game (#945). The game draws titles on the dark chat and
// scoreboard, so a dark title colour would be hard to read there. The web
// shows the colour staff picked; the game gets `liftForGame(colour)`: the
// same hue and saturation, made lighter until it reads on black (WCAG
// contrast of at least 4.5:1).
//
// Colours are "RRGGBB" with or without "#", like StoreItem.function. Results
// are upper case "RRGGBB" without "#".
//
// Pure functions: web, native and the server import this file.

/** Contrast against black a title colour needs in game. */
export const GAME_MIN_CONTRAST = 4.5;

const HEX_COLOUR = /^#?([0-9a-f]{6})$/i;
const SEARCH_STEPS = 50;

type Rgb = readonly [number, number, number];

function parseHex(hex: string): Rgb | null {
	const [, hex6] = HEX_COLOUR.exec(hex.trim()) ?? [];
	if (!hex6) {
		return null;
	}
	const channel = (at: number) => Number.parseInt(hex6.slice(at, at + 2), 16);
	return [channel(0), channel(2), channel(4)];
}

const toHex = (rgb: Rgb): string =>
	rgb
		.map((channel) => channel.toString(16).padStart(2, "0"))
		.join("")
		.toUpperCase();

function linear(channel: number): number {
	const c = channel / 255;
	return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of 0-255 channels. */
export function relativeLuminance([r, g, b]: Rgb): number {
	return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

const contrastOf = (rgb: Rgb): number => (relativeLuminance(rgb) + 0.05) / 0.05;

/** WCAG contrast of `hex` against black, or null when it is not a colour. */
export function contrastOnBlack(hex: string): number | null {
	const rgb = parseHex(hex);
	return rgb ? contrastOf(rgb) : null;
}

interface Hsl {
	h: number;
	l: number;
	s: number;
}

function hueOf(rgb: Rgb, max: number, delta: number): number {
	const r = rgb[0] / 255;
	const g = rgb[1] / 255;
	const b = rgb[2] / 255;
	if (delta === 0) {
		return 0;
	}
	if (max === r) {
		return 60 * (((g - b) / delta + 6) % 6);
	}
	if (max === g) {
		return 60 * ((b - r) / delta + 2);
	}
	return 60 * ((r - g) / delta + 4);
}

function toHsl(rgb: Rgb): Hsl {
	const max = Math.max(...rgb) / 255;
	const min = Math.min(...rgb) / 255;
	const delta = max - min;
	const l = (max + min) / 2;
	const spread = 1 - Math.abs(2 * l - 1);
	const s = delta === 0 || spread === 0 ? 0 : delta / spread;
	return { h: hueOf(rgb, max, delta), l, s };
}

/** HSL to 0-255 channels (CSS Color 4 formula, no branches per sector). */
function toRgb({ h, l, s }: Hsl): Rgb {
	const a = s * Math.min(l, 1 - l);
	const channel = (n: number): number => {
		const k = (n + h / 30) % 12;
		const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(Math.min(1, Math.max(0, value)) * 255);
	};
	return [channel(0), channel(8), channel(4)];
}

/**
 * `hex` made light enough to read on black in game: same hue and saturation,
 * the least lightness that gives a contrast of at least 4.5:1. A colour that
 * already reads comes back unchanged. Null when `hex` is not a colour.
 */
export function liftForGame(hex: string): string | null {
	const rgb = parseHex(hex);
	if (!rgb) {
		return null;
	}
	if (contrastOf(rgb) >= GAME_MIN_CONTRAST) {
		return toHex(rgb);
	}
	const hsl = toHsl(rgb);
	// Every channel grows with lightness, so contrast does too: search it.
	let low = hsl.l;
	let high = 1;
	for (let step = 0; step < SEARCH_STEPS; step += 1) {
		const middle = (low + high) / 2;
		if (contrastOf(toRgb({ ...hsl, l: middle })) >= GAME_MIN_CONTRAST) {
			high = middle;
		} else {
			low = middle;
		}
	}
	return toHex(toRgb({ ...hsl, l: high }));
}
