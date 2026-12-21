// A link preview's picture is read from its first bytes (#237): the type from
// the signature and the size from the header, never from the page's claims.
import { describe, expect, test } from "bun:test";

import { pictureInfo, pictureType } from "./image-size";

const ascii = (text: string) => [...text].map((ch) => ch.charCodeAt(0));
/** The bytes `write` puts into a fresh buffer of `size` bytes. */
const encode = (size: number, write: (view: DataView) => void) => {
	const view = new DataView(new ArrayBuffer(size));
	write(view);
	return [...new Uint8Array(view.buffer)];
};
const be16 = (n: number) => encode(2, (v) => v.setUint16(0, n));
const be32 = (n: number) => encode(4, (v) => v.setUint32(0, n));
const le16 = (n: number) => encode(2, (v) => v.setUint16(0, n, true));
const le24 = (n: number) =>
	encode(4, (v) => v.setUint32(0, n, true)).slice(0, 3);
const bytes = (...parts: number[][]) => Uint8Array.from(parts.flat());

const png = (width: number, height: number) =>
	bytes(
		[0x89, ...ascii("PNG\r\n\u001a\n")],
		be32(13),
		ascii("IHDR"),
		be32(width),
		be32(height),
		[8, 6, 0, 0, 0]
	);

const gif = (width: number, height: number) =>
	bytes(ascii("GIF89a"), le16(width), le16(height), [0, 0, 0]);

const jpeg = (width: number, height: number, frame = 0xc0) =>
	bytes(
		[0xff, 0xd8],
		// APP0 (JFIF) segment first, which has to be skipped.
		[0xff, 0xe0],
		be16(16),
		ascii("JFIF\u0000"),
		[1, 1, 0, 0, 1, 0, 1, 0, 0],
		[0xff, frame],
		be16(17),
		[8],
		be16(height),
		be16(width),
		[3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]
	);

const riff = (chunk: string, payload: number[]) =>
	bytes(
		ascii("RIFF"),
		[0, 0, 0, 0],
		ascii("WEBP"),
		ascii(chunk),
		[payload.length, 0, 0, 0],
		payload
	);

const webpExtended = (width: number, height: number) =>
	riff("VP8X", [0, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)]);

const webpLossless = (width: number, height: number) =>
	riff("VP8L", [
		0x2f,
		...encode(4, (v) =>
			v.setUint32(0, width - 1 + (height - 1) * 0x40_00, true)
		),
	]);

const webpLossy = (width: number, height: number) =>
	riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(width), ...le16(height)]);

describe("pictureInfo", () => {
	test.each([
		["PNG", png(1200, 630), "png", 1200, 630],
		["wide PNG", png(70_000, 2), "png", 70_000, 2],
		["GIF", gif(480, 270), "gif", 480, 270],
		["baseline JPEG", jpeg(1920, 1080), "jpeg", 1920, 1080],
		["progressive JPEG", jpeg(640, 640, 0xc2), "jpeg", 640, 640],
		["extended WebP", webpExtended(1600, 900), "webp", 1600, 900],
		["lossless WebP", webpLossless(300, 200), "webp", 300, 200],
		["lossy WebP", webpLossy(1024, 512), "webp", 1024, 512],
	] as const)("reads a %s", (_name, file, type, width, height) => {
		expect(pictureType(file)).toBe(type);
		expect(pictureInfo(file)).toEqual({ height, type, width });
	});

	test("JPEG fill bytes before a marker are skipped", () => {
		const file = jpeg(800, 600);
		const filled = bytes(
			[...file.subarray(0, 2)],
			[0xff],
			[...file.subarray(2)]
		);
		expect(pictureInfo(filled)).toEqual({
			height: 600,
			type: "jpeg",
			width: 800,
		});
	});

	test("a JPEG whose size comes after the bytes read has no size", () => {
		expect(pictureType(jpeg(800, 600).subarray(0, 24))).toBe("jpeg");
		expect(pictureInfo(jpeg(800, 600).subarray(0, 24))).toBeNull();
	});

	test("a picture with no area or a cut header is not drawn", () => {
		expect(pictureInfo(png(0, 630))).toBeNull();
		expect(pictureInfo(gif(480, 0))).toBeNull();
		expect(pictureInfo(png(1200, 630).subarray(0, 20))).toBeNull();
		expect(pictureInfo(webpExtended(10, 10).subarray(0, 26))).toBeNull();
	});

	test("a lossy WebP without the key frame's start code has no size", () => {
		const file = webpLossy(1024, 512);
		file[23] = 0;
		expect(pictureInfo(file)).toBeNull();
	});

	test("anything else is not a picture", () => {
		for (const file of [
			new Uint8Array(),
			bytes(ascii("<!doctype html><html><head>")),
			bytes(ascii('<svg xmlns="http://www.w3.org/2000/svg">')),
			bytes(ascii("RIFF"), [0, 0, 0, 0], ascii("AVI LIST")),
			bytes([0x00, 0x00, 0x00, 0x18], ascii("ftypavif")),
			bytes(ascii("GIF88a"), le16(10), le16(10)),
		]) {
			expect(pictureType(file)).toBeNull();
			expect(pictureInfo(file)).toBeNull();
		}
	});
});
