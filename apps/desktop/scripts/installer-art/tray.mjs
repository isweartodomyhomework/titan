// Draws the Windows tray icon, pixel by pixel, into two multi-size .ico files:
//   src-tauri/icons/tray-on-dark.ico   white glyph, for a dark taskbar
//   src-tauri/icons/tray-on-light.ico  ink glyph, for a light taskbar
// tray.rs picks one by the taskbar theme, and Windows picks the frame for the
// display scale (16 px at 100 %, 20 at 125 %, 24 at 150 %, 32 at 200 %, ...).
// The outputs are committed and no build runs this script. Run it after
// changing a map below (no dependencies):
//   bun scripts/installer-art/tray.mjs                      (from apps/desktop)
//   bun scripts/installer-art/tray.mjs --preview <folder>   also writes previews
// The previews show every frame over the Windows 11 dark (#202020) and light
// (#EEEEEE) taskbar, 8x with nearest-neighbour, plus a 1x strip.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { ico } from "./render.mjs";
import { C } from "./scenes.mjs";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * The sword mark (scenes.mjs markBody) simplified for the notification area:
 * the pommel and grip, the crossguard with its arms reaching out and a little
 * up, the legs dropping from the arms, and the blade down the middle to its
 * point, kept apart from the legs by a gap of background. Solid shapes only,
 * every edge on a whole pixel, about 1 px clear of the edge. One map per
 * frame, `#` the glyph; 40, 48 and 64 px are the 20, 24 and 32 px maps doubled.
 */
const GLYPH = {
	16: [
		"................",
		".......##.......",
		".......##.......",
		".......##.......",
		"..############..",
		"..#..######..#..",
		"..####.##.####..",
		".....#.##.#.....",
		".....#.##.#.....",
		".....#.##.#.....",
		".....#.##.#.....",
		".....#.##.#.....",
		".....#.##.#.....",
		".......##.......",
		".......##.......",
		"................",
	],
	20: [
		"....................",
		".........##.........",
		"........####........",
		".........##.........",
		".........##.........",
		"..################..",
		"..#...########...#..",
		"..#....#.##.#....#..",
		"..######.##.######..",
		".......#.##.#.......",
		".......#.##.#.......",
		".......#.##.#.......",
		"......#.####.#......",
		"......#.####.#......",
		"......#.####.#......",
		"......#.####.#......",
		"......#.####.#......",
		"........####........",
		".........##.........",
		"....................",
	],
	24: [
		"........................",
		"...........##...........",
		"..........#..#..........",
		"...........##...........",
		"...........##...........",
		"...........##...........",
		"...##################...",
		"...#....########....#...",
		"...#.....######.....#...",
		"...#.....#.##.#.....#...",
		"...#######.##.#######...",
		".........#.##.#.........",
		".........#.##.#.........",
		".........#.##.#.........",
		"........#.####.#........",
		"........#.####.#........",
		"........#.####.#........",
		"........#.####.#........",
		"........#.####.#........",
		"........#.####.#........",
		"..........####..........",
		"...........##...........",
		"...........##...........",
		"........................",
	],
	32: [
		"................................",
		"...............##...............",
		"..............#..#..............",
		"..............#..#..............",
		"...............##...............",
		"..............#..#..............",
		"..............#..#..............",
		"...........##########...........",
		"....###....##########....###....",
		"....#..##################..#....",
		"....#.....############.....#....",
		"....#.....#...####...#.....#....",
		"....####..#...####...#..####....",
		"........###...####...###........",
		"..........#...####...#..........",
		"..........#...####...#..........",
		"..........#...####...#..........",
		"..........#...####...#..........",
		"..........#...####...#..........",
		".........#...######...#.........",
		".........#...######...#.........",
		".........#...######...#.........",
		".........#...######...#.........",
		".........#...######...#.........",
		".........#...######...#.........",
		".........#...######...#.........",
		".........#...######...#.........",
		".........###.######.###.........",
		"..............####..............",
		"...............##...............",
		"...............##...............",
		"................................",
	],
};
const DOUBLED = { 40: 20, 48: 24, 64: 32 };
export const TRAY_SIZES = [16, 20, 24, 32, 40, 48, 64];

/** The opposite tone, 1 px around the glyph, so it reads on any taskbar. */
const HALO_ALPHA = 0.42;
export const VARIANTS = [
	{ name: "tray-on-dark", glyph: C.white, halo: C.ink },
	{ name: "tray-on-light", glyph: C.ink, halo: C.white },
];

/** The glyph as rows of booleans, size x size. */
export function glyph(size) {
	const base = DOUBLED[size];
	if (base) {
		const rows = glyph(base);
		const half = (n) => Math.floor(n / 2);
		const line = (y) =>
			Array.from({ length: size }, (_, x) => rows[half(y)][half(x)]);
		return Array.from({ length: size }, (_, y) => line(y));
	}
	const map = GLYPH[size];
	if (map?.length !== size || map.some((row) => row.length !== size)) {
		throw new Error(`tray glyph ${size}: map is not ${size}x${size}`);
	}
	if (map.some((row) => row !== [...row].reverse().join(""))) {
		throw new Error(`tray glyph ${size}: map is not symmetric`);
	}
	return map.map((row) => [...row].map((c) => c === "#"));
}

const rgb = (hex) =>
	[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const AROUND = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy]));

/** One frame as straight RGBA: the glyph opaque, its 8-neighbour halo translucent. */
export function frame(size, { glyph: fg, halo }) {
	const on = glyph(size);
	const at = (x, y) => on[y]?.[x] === true;
	const rgba = Buffer.alloc(size * size * 4);
	for (let y = 0; y < size; y += 1) {
		for (let x = 0; x < size; x += 1) {
			const i = (y * size + x) * 4;
			if (at(x, y)) {
				rgba.set([...rgb(fg), 255], i);
			} else if (AROUND.some(([dx, dy]) => at(x + dx, y + dy))) {
				rgba.set([...rgb(halo), Math.round(255 * HALO_ALPHA)], i);
			}
		}
	}
	return { width: size, height: size, rgba };
}

function chunk(type, data) {
	const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
	const out = Buffer.alloc(body.length + 8);
	out.writeUInt32BE(data.length, 0);
	body.copy(out, 4);
	out.writeUInt32BE(crc32(body), body.length + 4);
	return out;
}

/** A 32-bit RGBA PNG (colour type 6, filter 0 on every row). */
export function png({ width, height, rgba }) {
	const head = Buffer.alloc(13);
	head.writeUInt32BE(width, 0);
	head.writeUInt32BE(height, 4);
	head.set([8, 6, 0, 0, 0], 8);
	const row = width * 4;
	const raw = Buffer.alloc((row + 1) * height);
	for (let y = 0; y < height; y += 1) {
		rgba.copy(raw, y * (row + 1) + 1, y * row, (y + 1) * row);
	}
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", head),
		chunk("IDAT", deflateSync(raw, { level: 9 })),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

/** Panels ({ frame, bg }) over their taskbar colour, `cols` a row, `zoom`x nearest-neighbour. */
function sheet(panels, cols, zoom) {
	const cell = Math.max(...panels.map((p) => p.frame.width)) + 8;
	const width = cols * cell * zoom;
	const height = Math.ceil(panels.length / cols) * cell * zoom;
	const rgba = Buffer.alloc(width * height * 4, 255);
	panels.forEach(({ frame: f, bg }, n) => {
		const left = (n % cols) * cell * zoom;
		const top = Math.floor(n / cols) * cell * zoom;
		const pad = Math.floor((cell - f.width) / 2);
		for (let y = 0; y < cell * zoom; y += 1) {
			for (let x = 0; x < cell * zoom; x += 1) {
				const fx = Math.floor(x / zoom) - pad;
				const fy = Math.floor(y / zoom) - pad;
				const inside = fx >= 0 && fy >= 0 && fx < f.width && fy < f.height;
				const s = (fy * f.width + fx) * 4;
				const a = inside ? f.rgba[s + 3] / 255 : 0;
				const d = ((top + y) * width + left + x) * 4;
				rgb(bg).forEach((b, c) => {
					rgba[d + c] = Math.round(
						(inside ? f.rgba[s + c] : 0) * a + b * (1 - a)
					);
				});
			}
		}
	});
	return { width, height, rgba };
}

function main() {
	const write = (file, data) => {
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, data);
		console.log(`wrote ${file}`);
	};
	for (const variant of VARIANTS) {
		const frames = TRAY_SIZES.map((size) => ({
			size,
			png: png(frame(size, variant)),
		}));
		write(join(desktop, `src-tauri/icons/${variant.name}.ico`), ico(frames));
	}
	const at = process.argv.indexOf("--preview");
	if (at < 0) {
		return;
	}
	const dir = process.argv[at + 1];
	// Each variant over its own taskbar, then over the other one.
	const combos = [
		[VARIANTS[0], "#202020"],
		[VARIANTS[0], "#EEEEEE"],
		[VARIANTS[1], "#EEEEEE"],
		[VARIANTS[1], "#202020"],
	];
	const panels = (sizes) =>
		combos.flatMap(([v, bg]) => sizes.map((s) => ({ frame: frame(s, v), bg })));
	for (const size of TRAY_SIZES) {
		write(join(dir, `x8-${size}.png`), png(sheet(panels([size]), 4, 8)));
	}
	const strip = sheet(panels(TRAY_SIZES), TRAY_SIZES.length, 1);
	write(join(dir, "strip-1x.png"), png(strip));
}

if (import.meta.main ?? process.argv[1] === fileURLToPath(import.meta.url)) {
	main();
}
