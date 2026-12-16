/**
 * The streak flame without WebGL: the same fire as the shader in
 * flame-renderer.ts, worked out on the processor. Browsers refuse WebGL when
 * the graphics driver failed, when it is blocked or when the player turned it
 * off, and the fire has to move there too.
 *
 * The body of the fire is soft, so it is painted on a small grid and scaled
 * up; the embers are drawn sharp at full size. Pure apart from `drawFlameCpu`.
 */

import type { FlameLook } from "./flame-renderer";

export interface CpuFlame {
	/** The tier colour, each channel 0 to 1. */
	color: readonly [number, number, number];
	/** The page is light: deeper colour, less glow. */
	light: boolean;
	look: FlameLook;
	seed: number;
	/** Seconds on the clock. */
	time: number;
}

/** Where the avatar sits on the canvas, in canvas pixels, rows from the top. */
export interface FlamePlace {
	radius: number;
	x: number;
	y: number;
}

/** The widest grid the fire is painted on, whatever the size of the avatar. */
const MAX_GRID = 72;
const MIN_GRID = 24;
/** Grid cells per canvas pixel. */
const GRID_SCALE = 0.7;

const LATTICE = 256;

/** Random values at whole coordinates, the corners the noise runs between. */
const lattice = (() => {
	const values = new Float32Array(LATTICE * LATTICE);
	// A fixed sequence (a small linear generator), so a flame is repeatable.
	let state = 20_261_216;
	for (let i = 0; i < values.length; i += 1) {
		state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
		values[i] = state / 4_294_967_296;
	}
	return values;
})();

const corner = (x: number, y: number) =>
	lattice[(y % LATTICE) * LATTICE + (x % LATTICE)] ?? 0;

/** A whole number wrapped onto the lattice, also below zero. */
const wrap = (value: number) => ((value % LATTICE) + LATTICE) % LATTICE;

function noise(x: number, y: number): number {
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	let fx = x - ix;
	let fy = y - iy;
	fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
	fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
	const left = wrap(ix);
	const low = wrap(iy);
	const a = corner(left, low);
	const b = corner(left + 1, low);
	const c = corner(left, low + 1);
	const d = corner(left + 1, low + 1);
	return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}

function fbm(px: number, py: number): number {
	let x = px;
	let y = py;
	let sum = 0;
	let amp = 0.5;
	for (let i = 0; i < 3; i += 1) {
		sum += amp * noise(x, y);
		const nx = 1.6 * x + 1.2 * y + 7.3;
		y = -1.2 * x + 1.6 * y + 7.3;
		x = nx;
		amp *= 0.5;
	}
	return sum / 0.875;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (from: number, to: number, v: number) => {
	const t = clamp01((v - from) / (to - from));
	return t * t * (3 - 2 * t);
};

type Rgb = [number, number, number];

interface Palette {
	core: Rgb;
	mid: Rgb;
	tip: Rgb;
}

/** Tip, body and core of the fire, as the shader mixes them. */
function palette({ color, light }: CpuFlame): Palette {
	const each = (fn: (c: number) => number): Rgb => [
		fn(color[0]),
		fn(color[1]),
		fn(color[2]),
	];
	return {
		core: each((c) => mix(c ** 0.4, 1, light ? 0.38 : 0.62)),
		mid: each((c) => (light ? c ** 1.12 : c)),
		tip: each((c) => (light ? c ** 1.3 : c ** 1.9 * 0.92)),
	};
}

const lean = (flame: CpuFlame) =>
	(noise(flame.time * 0.45 + flame.seed, 1.7) - 0.5) * 0.5;

/** The colour of one pixel: tip, body or core by its heat. */
function tint(
	pixels: Uint8ClampedArray,
	at: number,
	{ core, mid, tip }: Palette,
	heat: number,
	burn: number
) {
	const body = smoothstep(0.02, 0.3, heat);
	const hot = smoothstep(0.28, 0.78, heat);
	for (let c = 0; c < 3; c += 1) {
		const base = mid[c] ?? 0;
		const fire = mix(mix(tip[c] ?? 0, base, body), core[c] ?? 0, hot);
		pixels[at + c] = mix(base, fire, burn) * 255;
	}
}

/**
 * Paint the body of the fire into `pixels` (RGBA, not premultiplied, rows from
 * the top), a grid of `width` by `height` with the avatar at `place`.
 */
export function paintFlame(
	pixels: Uint8ClampedArray,
	width: number,
	height: number,
	place: FlamePlace,
	flame: CpuFlame
) {
	const { look, seed, time } = flame;
	const colors = palette(flame);
	const glowPower = flame.light ? 0.1 : 0.2;
	const rise = time * look.speed;
	const top = 1 + look.height;
	const rim = 1.16;
	const stretch = top / rim;
	const leaning = lean(flame);
	pixels.fill(0);
	for (let row = 0; row < height; row += 1) {
		// Avatar space: its centre is 0,0 and its rim is 1 away, y up.
		const py = (place.y - row - 0.5) / place.radius;
		const lower = smoothstep(-0.72, 0.05, py);
		if (lower === 0) {
			// Nothing burns under the avatar.
			break;
		}
		const u = Math.min(1.3, Math.max(0, py / top));
		const waver = (noise(py * 1.1 - rise * 0.8, seed + 9) - 0.5) * 0.45;
		const shift = (leaning + waver) * u * u * (0.45 + look.height * 0.4);
		const narrow = 1 + 0.75 * u * u;
		const eggY = py > 0 ? py / stretch : py;
		const ragged = mix(0.22, 1.1, Math.min(u, 1));
		const ceiling = smoothstep(2.8, 3.15, py);
		for (let column = 0; column < width; column += 1) {
			const px = (column + 0.5 - place.x) / place.radius;
			const x = px - shift;
			const shape = rim - Math.hypot(x * narrow, eggY);
			if (shape + ragged * 0.5 <= 0 && shape <= -0.5) {
				continue;
			}
			let qx = x * 2 + seed * 3.1;
			let qy = py * 0.85 - rise;
			const bend = (fbm(qx * 0.5 + 4, qy * 0.5 - time * 0.3) - 0.5) * 0.8;
			qx += bend;
			qy += bend;
			let heat = (shape + (fbm(qx, qy) - 0.5) * ragged) * lower;
			heat -= ceiling + smoothstep(1.55, 1.85, Math.abs(px));
			const burn = smoothstep(0, 0.14, heat);
			const glow = smoothstep(-0.5, 0.06, shape) * lower * glowPower;
			const alpha = Math.max(burn, glow) * look.power;
			if (alpha <= 0) {
				continue;
			}
			const at = (row * width + column) * 4;
			pixels[at + 3] = alpha * 255;
			tint(pixels, at, colors, heat, burn);
		}
	}
}

export interface Ember {
	alpha: number;
	radius: number;
	x: number;
	y: number;
}

/** The embers above the fire, in canvas pixels. */
export function flameEmbers(place: FlamePlace, flame: CpuFlame): Ember[] {
	const { look, seed, time } = flame;
	const top = 1 + look.height;
	const leaning = lean(flame);
	const size = Math.max(0.04, 1.2 / place.radius);
	const whole = Math.floor(seed * 10);
	return Array.from({ length: look.sparks }, (_, k) => {
		const clock =
			time * (0.38 + 0.17 * corner(k, wrap(whole))) +
			corner(wrap(whole), k + 3);
		const born = Math.floor(clock);
		const life = clock - born;
		const x0 = (corner(wrap(born), wrap(whole + k * 17)) - 0.5) * 1.3;
		const x =
			x0 * (1 - 0.35 * life) + Math.sin(life * 5 + born) * 0.1 + leaning * life;
		const y = top * 0.72 + life * (top * 0.28 + 0.5);
		return {
			alpha: smoothstep(0, 0.12, life) * (1 - life) ** 1.4 * look.power,
			radius: size * (1 - 0.5 * life) * 0.75 * place.radius,
			x: place.x + x * place.radius,
			y: place.y - y * place.radius,
		};
	});
}

/** The grid for a canvas of this width. */
export const gridWidth = (width: number) =>
	Math.round(Math.min(MAX_GRID, Math.max(MIN_GRID, width * GRID_SCALE)));

let sheet: CanvasRenderingContext2D | null = null;

/** Draw one frame of `flame` on `ctx`, whose canvas fills the flame's box. */
export function drawFlameCpu(
	ctx: CanvasRenderingContext2D,
	place: FlamePlace,
	flame: CpuFlame
) {
	const { width, height } = ctx.canvas;
	sheet ??= document.createElement("canvas").getContext("2d");
	if (!sheet) {
		return;
	}
	const columns = gridWidth(width);
	const scale = columns / width;
	const rows = Math.ceil(height * scale);
	if (sheet.canvas.width < columns || sheet.canvas.height < rows) {
		sheet.canvas.width = Math.max(sheet.canvas.width, columns);
		sheet.canvas.height = Math.max(sheet.canvas.height, rows);
	}
	const image = sheet.createImageData(columns, rows);
	paintFlame(
		image.data,
		columns,
		rows,
		{ radius: place.radius * scale, x: place.x * scale, y: place.y * scale },
		flame
	);
	sheet.putImageData(image, 0, 0);
	ctx.clearRect(0, 0, width, height);
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(
		sheet.canvas,
		0,
		0,
		columns,
		rows,
		0,
		0,
		columns / scale,
		rows / scale
	);
	const [r, g, b] = palette(flame).core.map((c) => Math.round(c * 255));
	ctx.fillStyle = `rgb(${r} ${g} ${b})`;
	for (const ember of flameEmbers(place, flame)) {
		ctx.globalAlpha = ember.alpha;
		ctx.beginPath();
		ctx.arc(ember.x, ember.y, ember.radius, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.globalAlpha = 1;
}
