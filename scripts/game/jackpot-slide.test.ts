// The in-game jackpot draw slides a row of names to the winner (issue #687),
// with the run-down of the website draw. titan-casino/jackpot_slide.sp must
// keep the website's length and ease-out, stop on the winner the server sent,
// send at most 10 frames a second and stop with the round. The run-down is
// replayed here from the plugin's own numbers. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const CASINO = join(
	ROOT,
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting",
	"titan-casino"
);
const SLIDE = readFileSync(join(CASINO, "jackpot_slide.sp"), "utf8");
const JACKPOT = readFileSync(join(CASINO, "jackpot.sp"), "utf8");
const WEB = join(ROOT, "apps", "web", "src");
const DRAW_TSX = readFileSync(
	join(WEB, "components", "coinflip", "jackpot-draw.tsx"),
	"utf8"
);
const ARCADE_CSS = readFileSync(join(WEB, "arcade.css"), "utf8");
const LAND_MS_RE = /const LAND_MS = (\d+);/u;
const POT_LAND_RE = /animation: pot-land (\d+)ms cubic-bezier\(([^)]+)\)/u;
const RANDOM_RE = /GetRandomInt|GetURandomInt/u;
/** Code outside the test-only block. */
const LIVE = SLIDE.split("#if defined JACKPOT_SLIDE_TEST")[0] ?? "";

function num(name: string): number {
	const match = new RegExp(`^#define ${name}\\s+([0-9.]+)`, "mu").exec(SLIDE);
	if (!match?.[1]) {
		throw new Error(`jackpot_slide.sp has no #define ${name}`);
	}
	return Number(match[1]);
}

function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	if (start < 0) {
		throw new Error(`missing ${signature}`);
	}
	const end = source.indexOf("\n}\n", start);
	return source.slice(start, end);
}

const FRAME = num("SLIDE_FRAME");
const LAND = num("SLIDE_LAND_SECONDS");
const CURVE = [
	num("SLIDE_LAND_X1"),
	num("SLIDE_LAND_Y1"),
	num("SLIDE_LAND_X2"),
	num("SLIDE_LAND_Y2"),
] as const;
const MIN_TRAVEL = num("SLIDE_MIN_TRAVEL");

function bezier(s: number, p1: number, p2: number): number {
	const u = 1 - s;
	return 3 * u * u * s * p1 + 3 * u * s * s * p2 + s * s * s;
}

/** Slide_Ease: x(s) = t by bisection, then y(s), as the plugin does it. */
function ease(t: number): number {
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 24; i += 1) {
		const s = (lo + hi) / 2;
		if (bezier(s, CURVE[0], CURVE[2]) < t) {
			lo = s;
		} else {
			hi = s;
		}
	}
	return bezier((lo + hi) / 2, CURVE[1], CURVE[3]);
}

/** Slide_TargetCell + Slide_LandCell: the cell under the pointer per frame. */
function runDown(cell: number, winner: number, count: number, within: number) {
	let target = cell + MIN_TRAVEL;
	target += (((winner - (target % count)) % count) + count) % count;
	const from = cell + 0.5;
	const to = target + within;
	const frames = Math.round(LAND / FRAME);
	const cells: number[] = [];
	for (let frame = 1; frame <= frames; frame += 1) {
		cells.push(Math.floor(from + (to - from) * ease(frame / frames)));
	}
	return { cells, target };
}

describe("in-game jackpot slide (#687)", () => {
	test("runs down as long and with the same ease-out as the website", () => {
		const landMs = LAND_MS_RE.exec(DRAW_TSX)?.[1];
		expect(Number(landMs)).toBe(Math.round(LAND * 1000));
		const potLand = POT_LAND_RE.exec(ARCADE_CSS);
		expect(Number(potLand?.[1])).toBe(Math.round(LAND * 1000));
		expect(potLand?.[2]?.split(",").map(Number)).toEqual([...CURVE]);
	});

	test("stops on the server's winner and slows down to it", () => {
		for (const count of [1, 2, 3, 7, 32]) {
			for (let winner = 0; winner < count; winner += 1) {
				for (const within of [0.2, 0.5, 0.8]) {
					const start = 2 + winner * 5;
					const { cells, target } = runDown(start, winner, count, within);
					expect(target % count).toBe(winner);
					expect(target - start).toBeGreaterThanOrEqual(MIN_TRAVEL);
					expect(cells.at(-1)).toBe(target);
					expect(cells[0]).toBeGreaterThan(start);
					const steps: number[] = [];
					let previous = start;
					cells.forEach((cell, i) => {
						expect(cell).toBeGreaterThanOrEqual(previous);
						if (cell > previous) {
							steps.push(i);
						}
						previous = cell;
					});
					// Fast at first, slow at the end: the first second covers over
					// half of the way, and the last step comes half a second or
					// more after the one before.
					const oneSecond = Math.round(1 / FRAME);
					expect((cells[oneSecond - 1] ?? 0) - start).toBeGreaterThan(
						(target - start) / 2
					);
					const [beforeLast, last] = steps.slice(-2);
					expect(
						((last ?? 0) - (beforeLast ?? 0)) * FRAME
					).toBeGreaterThanOrEqual(0.5);
				}
			}
		}
	});

	test("one timer of at most 10 frames a second, gone at map end", () => {
		expect(FRAME).toBeGreaterThanOrEqual(0.1);
		const timers = LIVE.match(/CreateTimer\([^;]*\);/gu) ?? [];
		expect(timers.length).toBeGreaterThan(0);
		for (const timer of timers) {
			expect(timer).toContain("CreateTimer(SLIDE_FRAME, Timer_Slide,");
			expect(timer).toContain("TIMER_FLAG_NO_MAPCHANGE");
		}
		expect(body(SLIDE, "public Action Timer_Slide(")).toContain(
			"timer != s_hSlideTimer"
		);
		expect(body(SLIDE, "void Slide_Stop()")).toContain("s_hSlideTimer = null;");
	});

	test("only shows the server's result and stops with the round", () => {
		expect(LIVE).not.toMatch(RANDOM_RE);
		expect(body(JACKPOT, "void Jackpot_Reset(")).toContain("Slide_Stop();");
		const result = body(JACKPOT, "void Jackpot_OnDrawResult(");
		expect(result).toContain("Slide_Land(winnerSteamId, s_WinnerName);");
		expect(JACKPOT).toContain("void Jackpot_OnSlideLanded()");
		expect(body(SLIDE, "public Action Timer_Slide(")).toContain(
			"Jackpot_OnSlideLanded();"
		);
	});
});
