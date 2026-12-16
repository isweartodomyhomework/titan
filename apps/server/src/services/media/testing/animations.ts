// Real animated pictures for the media upload tests, built in code: GIFs of
// any size and frame count (with optional metadata blocks carrying PLANTED)
// and animated WebPs made of still WebP frames. Test-only.

import { webpChunks } from "../../page-background/sniff";
import { PLANTED, webp } from "../../page-background/testing/pictures";

const FRAME_CHUNKS = new Set(["ALPH", "VP8 ", "VP8L"]);

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
}

const le16 = (value: number): number[] => [
	value % 256,
	Math.floor(value / 256),
];
const le24 = (value: number): number[] => [
	value % 256,
	Math.floor(value / 256) % 256,
	Math.floor(value / 65_536),
];

/** Data sub-blocks of at most 255 bytes, then the 0 terminator. */
function subBlocks(data: Uint8Array): Uint8Array {
	const parts: Uint8Array[] = [];
	for (let at = 0; at < data.length; at += 255) {
		const block = data.subarray(at, at + 255);
		parts.push(new Uint8Array([block.length]), block);
	}
	parts.push(new Uint8Array([0]));
	return join(parts);
}

/**
 * LZW of 2-bit pixels with a clear code after every two, so the codes stay
 * three bits wide: large, but every decoder reads it.
 */
function lzw(pixels: number[]): Uint8Array {
	const CLEAR = 4;
	const END = 5;
	const codes: number[] = [];
	for (let at = 0; at < pixels.length; at += 2) {
		codes.push(CLEAR, ...pixels.slice(at, at + 2));
	}
	codes.push(END);
	const out: number[] = [];
	let buffer = 0;
	let bits = 0;
	for (const code of codes) {
		buffer += code * 2 ** bits;
		bits += 3;
		while (bits >= 8) {
			out.push(buffer % 256);
			buffer = Math.floor(buffer / 256);
			bits -= 8;
		}
	}
	if (bits > 0) {
		out.push(buffer);
	}
	return new Uint8Array(out);
}

export interface GifOptions {
	/** Frames of the animation (1: a still GIF). */
	frames?: number;
	/** A comment and a foreign application block, both carrying PLANTED. */
	metadata?: boolean;
	/** A comment block of this many bytes, to make the file large. */
	padding?: number;
}

/** A real GIF of `width` x `height`, four colours, looping forever. */
export function gif(
	width: number,
	height: number,
	{ frames = 2, metadata = false, padding = 0 }: GifOptions = {}
): Uint8Array<ArrayBuffer> {
	const parts: Uint8Array[] = [
		text("GIF89a"),
		// Canvas, a global table of four colours, background 0, no aspect.
		new Uint8Array([...le16(width), ...le16(height), 0x81, 0, 0]),
		new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]),
		new Uint8Array([0x21, 0xff, 11]),
		text("NETSCAPE2.0"),
		new Uint8Array([3, 1, 0, 0, 0]),
	];
	if (metadata) {
		parts.push(new Uint8Array([0x21, 0xfe]), subBlocks(text(PLANTED)));
		parts.push(new Uint8Array([0x21, 0xff, 11]), text("XMP DataXMP"));
		parts.push(subBlocks(text(PLANTED)));
	}
	if (padding > 0) {
		parts.push(
			new Uint8Array([0x21, 0xfe]),
			subBlocks(new Uint8Array(padding))
		);
	}
	for (let frame = 0; frame < frames; frame += 1) {
		const pixels = Array.from(
			{ length: width * height },
			(_, i) => (i + frame) % 4
		);
		parts.push(
			// Graphic control: 0.1 s a frame.
			new Uint8Array([0x21, 0xf9, 4, 0, 10, 0, 0, 0]),
			new Uint8Array([0x2c, 0, 0, 0, 0, ...le16(width), ...le16(height), 0]),
			new Uint8Array([2]),
			subBlocks(lzw(pixels))
		);
	}
	parts.push(new Uint8Array([0x3b]));
	return join(parts);
}

function riffChunk(type: string, data: Uint8Array): Uint8Array {
	const pad = data.length % 2;
	const out = new Uint8Array(8 + data.length + pad);
	out.set(text(type), 0);
	new DataView(out.buffer).setUint32(4, data.length, true);
	out.set(data, 8);
	return out;
}

/** The image chunks of a still WebP (ALPH, VP8, VP8L), as a frame holds them. */
function frameChunks(still: Uint8Array): Uint8Array {
	const kept = [...webpChunks(still)]
		.filter(({ type }) => FRAME_CHUNKS.has(type))
		.map(({ data, size }) =>
			still.subarray(data - 8, data + size + (size % 2))
		);
	return join(kept);
}

/** A real animated WebP of `width` x `height` with `frames` still frames. */
export async function animatedWebpOf(
	width: number,
	height: number,
	{ frames = 2, metadata = false }: Omit<GifOptions, "padding"> = {}
): Promise<Uint8Array<ArrayBuffer>> {
	const still = await webp(width, height);
	const vp8x = new Uint8Array([
		// Animation, plus EXIF and XMP when metadata is asked for.
		metadata ? 0x02 + 0x08 + 0x04 : 0x02,
		0,
		0,
		0,
		...le24(width - 1),
		...le24(height - 1),
	]);
	const chunks: Uint8Array[] = [
		text("WEBP"),
		riffChunk("VP8X", vp8x),
		// Background white, loop forever.
		riffChunk("ANIM", new Uint8Array([255, 255, 255, 255, 0, 0])),
	];
	for (let frame = 0; frame < frames; frame += 1) {
		const header = new Uint8Array([
			...le24(0),
			...le24(0),
			...le24(width - 1),
			...le24(height - 1),
			...le24(100),
			0,
		]);
		chunks.push(riffChunk("ANMF", join([header, frameChunks(still)])));
	}
	if (metadata) {
		chunks.push(riffChunk("EXIF", text(`MM\0*${PLANTED}`)));
		chunks.push(riffChunk("XMP ", text(PLANTED)));
	}
	const body = join(chunks);
	const head = new Uint8Array(8);
	head.set(text("RIFF"), 0);
	new DataView(head.buffer).setUint32(4, body.length, true);
	return join([head, body]);
}
