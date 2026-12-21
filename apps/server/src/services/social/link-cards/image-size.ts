// What a link preview's picture really is (#237): its type and pixel size,
// read from the first bytes of the file (no decoding). Anything that is not
// a PNG, JPEG, GIF or WebP picture is not drawn.

export interface PictureInfo {
	height: number;
	type: "gif" | "jpeg" | "png" | "webp";
	width: number;
}

const startsWith = (bytes: Uint8Array, at: number, ascii: string) =>
	bytes.length >= at + ascii.length &&
	[...ascii].every((ch, i) => bytes[at + i] === ch.charCodeAt(0));

const u16be = (b: Uint8Array, at: number) =>
	((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const u16le = (b: Uint8Array, at: number) =>
	(b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, at: number) =>
	u16le(b, at) | ((b[at + 2] ?? 0) << 16);
const u32be = (b: Uint8Array, at: number) =>
	u16be(b, at) * 0x1_00_00 + u16be(b, at + 2);

const sized = (
	type: PictureInfo["type"],
	width: number,
	height: number
): PictureInfo | null =>
	width > 0 && height > 0 ? { height, type, width } : null;

function pngInfo(b: Uint8Array): PictureInfo | null {
	// Signature, then the IHDR chunk: length, "IHDR", width, height.
	if (b.length < 24 || !startsWith(b, 12, "IHDR")) {
		return null;
	}
	return sized("png", u32be(b, 16), u32be(b, 20));
}

function gifInfo(b: Uint8Array): PictureInfo | null {
	return b.length < 10 ? null : sized("gif", u16le(b, 6), u16le(b, 8));
}

/** Start-of-frame markers that carry the size (not DHT, JPG or DAC). */
const SOF_MARKERS = new Set([
	0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function jpegInfo(b: Uint8Array): PictureInfo | null {
	let at = 2;
	while (at + 9 < b.length) {
		if (b[at] !== 0xff) {
			return null;
		}
		const marker = b[at + 1] ?? 0;
		// Fill bytes and markers without a length.
		if (marker === 0xff) {
			at += 1;
			continue;
		}
		if (
			marker === 0xd8 ||
			marker === 0x01 ||
			(marker >= 0xd0 && marker <= 0xd7)
		) {
			at += 2;
			continue;
		}
		if (SOF_MARKERS.has(marker)) {
			return sized("jpeg", u16be(b, at + 7), u16be(b, at + 5));
		}
		const length = u16be(b, at + 2);
		if (length < 2) {
			return null;
		}
		at += 2 + length;
	}
	return null;
}

function webpInfo(b: Uint8Array): PictureInfo | null {
	if (startsWith(b, 12, "VP8X") && b.length >= 30) {
		return sized("webp", u24le(b, 24) + 1, u24le(b, 27) + 1);
	}
	if (startsWith(b, 12, "VP8L") && b.length >= 25) {
		const bits =
			(b[21] ?? 0) |
			((b[22] ?? 0) << 8) |
			((b[23] ?? 0) << 16) |
			((b[24] ?? 0) << 24);
		return sized("webp", (bits & 0x3f_ff) + 1, ((bits >>> 14) & 0x3f_ff) + 1);
	}
	if (startsWith(b, 12, "VP8 ") && b.length >= 30) {
		// The key frame's start code, then 14-bit width and height.
		if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) {
			return null;
		}
		return sized("webp", u16le(b, 26) & 0x3f_ff, u16le(b, 28) & 0x3f_ff);
	}
	return null;
}

type PictureType = PictureInfo["type"];

/** The picture type the first bytes announce, or null for anything else. */
export function pictureType(bytes: Uint8Array): PictureType | null {
	if (
		bytes.length >= 8 &&
		bytes[0] === 0x89 &&
		startsWith(bytes, 1, "PNG\r\n\u001a\n")
	) {
		return "png";
	}
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return "jpeg";
	}
	if (startsWith(bytes, 0, "GIF87a") || startsWith(bytes, 0, "GIF89a")) {
		return "gif";
	}
	if (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WEBP")) {
		return "webp";
	}
	return null;
}

const READERS: Record<PictureType, (b: Uint8Array) => PictureInfo | null> = {
	gif: gifInfo,
	jpeg: jpegInfo,
	png: pngInfo,
	webp: webpInfo,
};

/**
 * The picture's type and size, or null when the bytes are not a picture we
 * draw or its size cannot be read from them.
 */
export function pictureInfo(bytes: Uint8Array): PictureInfo | null {
	const type = pictureType(bytes);
	return type ? READERS[type](bytes) : null;
}
