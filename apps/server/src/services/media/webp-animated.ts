// An animated WebP kept as sent, less its metadata: the ICC profile, EXIF and
// XMP chunks are dropped and their flags cleared in the VP8X header. The
// frames (ANMF) and the loop and background settings (ANIM) stay untouched.

import { webpChunks } from "../page-background/sniff";

/** Chunks of an animation that carry no metadata. */
const KEPT = new Set(["VP8X", "ANIM", "ANMF", "ALPH", "VP8 ", "VP8L"]);
/** VP8X flag bits of an ICC profile, EXIF and XMP. */
const VP8X_ICC = 0x20;
const VP8X_EXIF = 0x08;
const VP8X_XMP = 0x04;
/** VP8X data: flags, three reserved bytes, canvas width - 1 and height - 1. */
const VP8X_BYTES = 10;

export class WebpFormatError extends Error {}

export interface AnimatedWebpInfo {
	height: number;
	stripped: Uint8Array;
	width: number;
}

const uint24 = (bytes: Uint8Array, at: number): number =>
	(bytes[at] ?? 0) + (bytes[at + 1] ?? 0) * 256 + (bytes[at + 2] ?? 0) * 65_536;

/** The canvas size and the copy without metadata; throws when damaged. */
export function readAnimatedWebp(bytes: Uint8Array): AnimatedWebpInfo {
	const parts: Uint8Array[] = [];
	let width = 0;
	let height = 0;
	let frames = 0;
	for (const { data, size, type } of webpChunks(bytes)) {
		const padded = size + (size % 2);
		if (data + size > bytes.length) {
			throw new WebpFormatError("The WebP ends inside a chunk");
		}
		if (!KEPT.has(type)) {
			continue;
		}
		const chunk = bytes.slice(data - 8, Math.min(data + padded, bytes.length));
		if (type === "VP8X" && size >= VP8X_BYTES) {
			// biome-ignore lint/suspicious/noBitwiseOperators: clears three flag bits
			chunk[8] = (chunk[8] ?? 0) & ~(VP8X_ICC | VP8X_EXIF | VP8X_XMP);
			width = uint24(bytes, data + 4) + 1;
			height = uint24(bytes, data + 7) + 1;
		}
		frames += type === "ANMF" ? 1 : 0;
		parts.push(chunk);
	}
	if (frames === 0 || width === 0 || height === 0) {
		throw new WebpFormatError("The WebP animation is damaged");
	}
	const length = 12 + parts.reduce((sum, part) => sum + part.length, 0);
	const stripped = new Uint8Array(length);
	stripped.set(bytes.subarray(0, 12), 0);
	new DataView(stripped.buffer).setUint32(4, length - 8, true);
	let at = 12;
	for (const part of parts) {
		stripped.set(part, at);
		at += part.length;
	}
	return { height, stripped, width };
}
