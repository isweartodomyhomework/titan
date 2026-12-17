// Names on the in-game jackpot draw (issue #687): titan-casino/jackpot_slide.sp
// turns control bytes into spaces and cuts every name by characters and by
// bytes on a whole UTF-8 character, so the last frame (five names and the
// winner's line) stays under SourceMod's 218-byte HUD limit with CJK and emoji
// names and a long name from the server. The cut is replayed here byte by byte
// from the plugin's own numbers. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting"
);
const SLIDE = readFileSync(
	join(SCRIPTING, "titan-casino", "jackpot_slide.sp"),
	"utf8"
);
const JACKPOT = readFileSync(
	join(SCRIPTING, "titan-casino", "jackpot.sp"),
	"utf8"
);
const STRING_INC = readFileSync(
	join(SCRIPTING, "include", "titan", "common", "string.inc"),
	"utf8"
);
const NAME_BUFFER_RE = /s_SlideNames\[MAXPLAYERS \+ 1\]\[(\d+)\]/u;
const HUD_LIMIT = 218;
const MAX_NAME_LENGTH = 128;
const DOTS = [0x2e, 0x2e, 0x2e];
const utf8 = new TextEncoder();
const strict = new TextDecoder("utf-8", { fatal: true });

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
	return source.slice(start, source.indexOf("\n}\n", start));
}

const NAME_CHARS = num("SLIDE_NAME_CHARS");
const NAME_BYTES = num("SLIDE_NAME_BYTES");
const SIDE = num("SLIDE_SIDE");
const NAME_BUFFER = Number(NAME_BUFFER_RE.exec(SLIDE)?.[1]);

/** A copy into a char[size] (GetClientName, strcopy): a plain byte cut. */
function copy(bytes: number[], size: number): number[] {
	return bytes.slice(0, size - 1);
}

/** IsCharMB: bytes of the character this lead byte starts, 0 for ASCII. */
function charBytes(lead: number): number {
	if (lead < 0x80) {
		return 0;
	}
	if (lead >= 0xc0 && lead < 0xe0) {
		return 2;
	}
	if (lead >= 0xe0 && lead < 0xf0) {
		return 3;
	}
	return lead >= 0xf0 && lead < 0xf8 ? 4 : 1;
}

/** A UTF-8 continuation byte (10xxxxxx). */
function isContinuation(b: number | undefined): boolean {
	return b !== undefined && b >= 0x80 && b < 0xc0;
}

/** Titan_Truncate: `maxChars` characters, "..." when cut; stops at the end. */
function truncate(bytes: number[], maxlen: number, maxChars: number): number[] {
	let chars = 0;
	let i = 0;
	while (i < bytes.length) {
		if (chars === maxChars) {
			return copy([...bytes.slice(0, i), ...DOTS], maxlen);
		}
		chars += 1;
		i = Math.min(i + (charBytes(bytes[i] ?? 0) || 1), bytes.length);
	}
	return bytes;
}

/** Slide_FitName (with Slide_CleanName) on a name in s_SlideNames. */
function fit(bytes: number[]): number[] {
	const cleaned = bytes.map((b) => (b < 0x20 ? 0x20 : b));
	const name = truncate(cleaned, NAME_BUFFER, NAME_CHARS);
	if (name.length <= NAME_BYTES + DOTS.length) {
		return name;
	}
	let cut = NAME_BYTES;
	while (cut > 0 && isContinuation(name[cut])) {
		cut -= 1;
	}
	return copy([...name.slice(0, cut), ...DOTS], NAME_BUFFER);
}

/** Slide_Row(won = true): the last frame, centred on `row[SIDE]`. */
function lastFrame(row: number[][]): number[] {
	const out: number[] = [...utf8.encode("▼\n")];
	row.forEach((name, i) => {
		const centre = i === SIDE;
		out.push(...(centre ? utf8.encode(">> ") : []), ...name);
		out.push(...(centre ? utf8.encode(" <<") : []));
		out.push(...(i < row.length - 1 ? utf8.encode("     ") : []));
	});
	out.push(...utf8.encode("\n"), ...(row[SIDE] ?? []));
	out.push(...utf8.encode(" wins the jackpot!"));
	return out;
}

const PLAYER_NAMES = [
	"龍".repeat(40),
	"가나다라".repeat(8),
	"😀".repeat(20),
	"𠀀".repeat(16),
	"a龍".repeat(20),
	"x".repeat(31),
];
/** The winner from the draw result when they already left (s_WinnerName). */
const SERVER_NAME = "鳳".repeat(42);

describe("names on the in-game jackpot draw (#687)", () => {
	test("the plugin draws the row the way this test builds it", () => {
		expect(NAME_BUFFER).toBeGreaterThan(NAME_BYTES + DOTS.length);
		const row = body(SLIDE, "static void Slide_Row(");
		for (const part of ['"▼\\n"', '">> "', '" <<"', '"     "']) {
			expect(row).toContain(part);
		}
		expect(row).toContain(
			'"%s\\n%s wins the jackpot!", row, s_SlideNames[center]'
		);
		const add = body(SLIDE, "void Slide_AddEntrant(");
		expect(add).toContain("Slide_FitName(s_SlideNames[s_SlideCount]");
		expect(body(SLIDE, "void Slide_Land(")).toContain(
			"Slide_FitName(s_SlideNames[winner]"
		);
		expect(body(SLIDE, "static void Slide_FitName(")).toContain(
			"Slide_CleanName(name);"
		);
	});

	test("every name is cut by characters and bytes on a whole character", () => {
		for (const name of [...PLAYER_NAMES, SERVER_NAME]) {
			const fitted = fit(copy([...utf8.encode(name)], NAME_BUFFER));
			expect(fitted.length).toBeLessThanOrEqual(NAME_BYTES + DOTS.length);
			expect(() => strict.decode(new Uint8Array(fitted))).not.toThrow();
		}
		// A name the copy into the row cut inside an emoji (47 of 48 bytes).
		const split = copy([...utf8.encode("😀".repeat(20))], NAME_BUFFER);
		expect(() => strict.decode(new Uint8Array(split))).toThrow();
		const whole = strict.decode(new Uint8Array(fit(split)));
		expect(whole).toBe(`${"😀".repeat(NAME_BYTES / 4)}...`);
		expect(strict.decode(new Uint8Array(fit([...utf8.encode("Ann")])))).toBe(
			"Ann"
		);
	});

	test("the last frame stays under the HUD limit", () => {
		const fromServer = fit(
			copy(copy([...utf8.encode(SERVER_NAME)], MAX_NAME_LENGTH), NAME_BUFFER)
		);
		const names = PLAYER_NAMES.map((name) =>
			fit(copy([...utf8.encode(name)], NAME_BUFFER))
		);
		let longest = 0;
		for (let first = 0; first < names.length; first += 1) {
			const row = [0, 1, 2, 3, 4].map(
				(k) => names[(first + k) % names.length] ?? []
			);
			for (const winner of [row[SIDE] ?? [], fromServer]) {
				row[SIDE] = winner;
				longest = Math.max(longest, lastFrame(row).length);
			}
		}
		expect(longest).toBeGreaterThan(150);
		expect(longest).toBeLessThan(HUD_LIMIT);
	});

	test("control bytes in a name become spaces, also in the winner's name", () => {
		const name = fit([...utf8.encode("a\nb\tc\u0007d")]);
		expect(strict.decode(new Uint8Array(name))).toBe("a b c d");
		const clean = body(SLIDE, "void Slide_CleanName(");
		expect(clean).toContain("(name[i] & 0xFF) < 0x20");
		const result = body(JACKPOT, "void Jackpot_OnDrawResult(");
		const named = result.indexOf("GetClientName(winner, s_WinnerName");
		const cleaned = result.indexOf("Slide_CleanName(s_WinnerName);");
		expect(named).toBeGreaterThan(0);
		expect(cleaned).toBeGreaterThan(named);
		expect(cleaned).toBeLessThan(result.indexOf("Slide_Land("));
	});

	test("Titan_Truncate stops at the end of a cut character", () => {
		const truncateSp = body(STRING_INC, "stock void Titan_Truncate(");
		expect(truncateSp).not.toContain("i += bytes");
		expect(truncateSp).toContain("while (bytes-- > 0 && text[i] != '\\0')");
		// The lead byte of an emoji with only two of its four bytes left.
		const cut = [0x61, 0xf0, 0x9f];
		expect(truncate(cut, 8, NAME_CHARS)).toEqual(cut);
		expect(truncate(cut, 8, 1)).toEqual([0x61, ...DOTS]);
	});

	test("the round settles before the last frame is sent", () => {
		const timer = body(SLIDE, "public Action Timer_Slide(");
		const landed = timer.indexOf("Jackpot_OnSlideLanded();");
		expect(landed).toBeGreaterThan(timer.indexOf("s_Phase = Slide_Idle;"));
		expect(landed).toBeLessThan(timer.indexOf("Slide_Show(true, false);"));
	});
});
