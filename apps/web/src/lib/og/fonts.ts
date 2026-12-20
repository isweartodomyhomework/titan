/**
 * The site's own fonts for the share cards, as static TTF instances in
 * public/fonts/og (satori reads neither WOFF2 nor variable fonts): Hanken
 * Grotesk 500/700 for text (the same files as apps/discord-bot/assets/fonts),
 * Mona Sans ExtraBold Wide for titles (the profile card's file). Latin only,
 * like the site's subsets; glyphs.ts leaves out what they do not draw, so a
 * card never fetches a font at render time. Both families are under the SIL
 * Open Font License 1.1. Loaded once per process.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { fontCoverage } from "./glyphs";
import { FONT } from "./theme";

// public/ is copied whole into the web image (apps/web/Dockerfile).
const DIR = join(process.cwd(), "public/fonts/og");

const FILES = [
	{
		name: FONT.text,
		read: () => readFile(join(DIR, "HankenGrotesk-Medium.ttf")),
		weight: 500,
	},
	{
		name: FONT.text,
		read: () => readFile(join(DIR, "HankenGrotesk-Bold.ttf")),
		weight: 700,
	},
	{
		name: FONT.display,
		read: () => readFile(join(DIR, "MonaSans-ExtraBold-Wide.ttf")),
		weight: 800,
	},
] as const;

export interface CardFont {
	data: Buffer;
	name: string;
	style: "normal";
	weight: 500 | 700 | 800;
}

export interface CardFonts {
	/** Code points every card font draws: text outside it is left out. */
	covered: ReadonlySet<number>;
	fonts: CardFont[];
}

let loading: Promise<CardFonts> | null = null;

async function load(): Promise<CardFonts> {
	const fonts = await Promise.all(
		FILES.map(async ({ name, read, weight }) => ({
			data: await read(),
			name,
			style: "normal" as const,
			weight,
		}))
	);
	const [first, ...rest] = fonts.map((f) => fontCoverage(f.data));
	const covered = new Set(
		[...(first ?? [])].filter((cp) => rest.every((set) => set.has(cp)))
	);
	return { covered, fonts };
}

/** The card fonts; a failed read is retried on the next card. */
export function cardFonts(): Promise<CardFonts> {
	loading ??= load().catch((error: unknown) => {
		loading = null;
		throw error;
	});
	return loading;
}
