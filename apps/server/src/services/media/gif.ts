// Reads a GIF's block structure without decoding a pixel: its canvas size,
// how many frames it has, and a copy without the blocks that can carry
// metadata: of the extension blocks only frame timing and the loop count stay.
// A GIF that ends early or has an unknown block is refused as damaged.

const HEADER_BYTES = 6;
const SCREEN_DESCRIPTOR_BYTES = 7;
const IMAGE_DESCRIPTOR_BYTES = 10;

const EXTENSION = 0x21;
const IMAGE = 0x2c;
const TRAILER = 0x3b;
/** Frame timing and transparency: what an animation needs to play. */
const GRAPHIC_CONTROL_LABEL = 0xf9;
const APPLICATION_LABEL = 0xff;
/** Colour table flag (top bit) and its size (low three bits) of a packed byte. */
const TABLE_FLAG = 0x80;
const TABLE_SIZE = 0x07;

/** Application blocks a player may keep: the loop count of an animation. */
const KEPT_APPLICATIONS = new Set(["NETSCAPE2.0", "ANIMEXTS1.0"]);

export class GifFormatError extends Error {}

export interface GifInfo {
	frames: number;
	height: number;
	/** The GIF without comments, texts and foreign application blocks. */
	stripped: Uint8Array;
	width: number;
}

export const isGif = (bytes: Uint8Array): boolean => {
	const head = String.fromCharCode(...bytes.subarray(0, HEADER_BYTES));
	return head === "GIF87a" || head === "GIF89a";
};

const tableBytes = (packed: number): number =>
	// biome-ignore lint/suspicious/noBitwiseOperators: GIF packs flags into bits
	(packed & TABLE_FLAG) === 0 ? 0 : 3 * 2 ** ((packed & TABLE_SIZE) + 1);

/** Where the data sub-blocks starting at `at` end (after the 0 terminator). */
function skipSubBlocks(bytes: Uint8Array, start: number): number {
	let at = start;
	for (;;) {
		const size = bytes[at];
		if (size === undefined) {
			throw new GifFormatError("The GIF ends inside a block");
		}
		at += 1 + size;
		if (size === 0) {
			return at;
		}
	}
}

/** Where the frame starting at `at` ends. */
function skipFrame(bytes: Uint8Array, at: number): number {
	const local = bytes[at + 9];
	if (local === undefined) {
		throw new GifFormatError("The GIF ends inside a frame");
	}
	// Descriptor, local colour table, LZW code size, then the data.
	return skipSubBlocks(
		bytes,
		at + IMAGE_DESCRIPTOR_BYTES + tableBytes(local) + 1
	);
}

/** Whether the extension block starting at `at` stays in the stripped copy. */
function keepsExtension(bytes: Uint8Array, at: number): boolean {
	const label = bytes[at + 1];
	if (label !== APPLICATION_LABEL) {
		return label === GRAPHIC_CONTROL_LABEL;
	}
	const size = Math.min(bytes[at + 2] ?? 0, 11);
	const name = String.fromCharCode(...bytes.subarray(at + 3, at + 3 + size));
	return KEPT_APPLICATIONS.has(name);
}

/** The GIF's facts and its stripped copy; throws GifFormatError when damaged. */
export function readGif(bytes: Uint8Array): GifInfo {
	if (!isGif(bytes) || bytes.length < HEADER_BYTES + SCREEN_DESCRIPTOR_BYTES) {
		throw new GifFormatError("Not a GIF");
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const width = view.getUint16(HEADER_BYTES, true);
	const height = view.getUint16(HEADER_BYTES + 2, true);
	const packed = bytes[HEADER_BYTES + 4] ?? 0;
	let at = HEADER_BYTES + SCREEN_DESCRIPTOR_BYTES + tableBytes(packed);
	const kept: Uint8Array[] = [bytes.subarray(0, at)];
	let frames = 0;
	for (;;) {
		const start = at;
		const marker = bytes[at];
		if (marker === TRAILER) {
			kept.push(bytes.subarray(at, at + 1));
			break;
		}
		if (marker === IMAGE) {
			at = skipFrame(bytes, at);
			frames += 1;
			kept.push(bytes.subarray(start, at));
		} else if (marker === EXTENSION) {
			at = skipSubBlocks(bytes, at + 2);
			if (keepsExtension(bytes, start)) {
				kept.push(bytes.subarray(start, at));
			}
		} else {
			throw new GifFormatError("The GIF has an unknown block");
		}
		if (at > bytes.length) {
			throw new GifFormatError("The GIF ends inside a block");
		}
	}
	if (frames === 0 || width === 0 || height === 0) {
		throw new GifFormatError("The GIF has no picture");
	}
	const stripped = new Uint8Array(kept.reduce((sum, p) => sum + p.length, 0));
	let out = 0;
	for (const part of kept) {
		stripped.set(part, out);
		out += part.length;
	}
	return { frames, height, stripped, width };
}
