// What the media bucket keeps of an upload: the type read from the bytes,
// stills re-encoded to WebP without metadata, animations kept as sent less
// their metadata blocks, and every refusal with its fixed code.
import { describe, expect, test } from "bun:test";

import {
	MEDIA_UPLOAD_ERROR_CODES as CODES,
	MEDIA_UPLOAD_LIMITS as LIMITS,
} from "@hype/contracts/media-uploads";
import { Image } from "bun";

import { webpChunks } from "../page-background/sniff";
import {
	asText,
	jpegWithExif,
	NOT_PICTURES,
	PLANTED,
	png,
	pngClaiming,
	pngSized,
	webp,
} from "../page-background/testing/pictures";
import { readGif } from "./gif";
import { MediaUploadError, prepareMedia } from "./prepare";
import { animatedWebpOf, gif } from "./testing/animations";

const chunkTypes = (bytes: Uint8Array): string[] =>
	[...webpChunks(bytes)].map((chunk) => chunk.type);

/** The refusal prepareMedia throws for `bytes`, as [status, code]. */
async function refusal(bytes: Uint8Array): Promise<[number, string]> {
	try {
		await prepareMedia(bytes);
	} catch (error) {
		if (error instanceof MediaUploadError) {
			return [error.status, error.code];
		}
		throw error;
	}
	throw new Error("expected a refusal");
}

describe("stills become WebP without metadata", () => {
	test("PNG with a comment and ICC profile", async () => {
		const out = await prepareMedia(png(320, 180, { metadata: true }));
		expect(out).toMatchObject({
			animated: false,
			ext: "webp",
			height: 180,
			type: "image/webp",
			width: 320,
		});
		expect(asText(out.bytes)).not.toContain(PLANTED);
		expect(chunkTypes(out.bytes)).not.toContain("ICCP");
		expect(asText(out.bytes.subarray(8, 12))).toBe("WEBP");
		const back = await new Image(out.bytes).metadata();
		expect([back.width, back.height]).toEqual([320, 180]);
	});

	test("JPEG with EXIF", async () => {
		const out = await prepareMedia(await jpegWithExif(64, 48));
		expect([out.type, out.width, out.height]).toEqual(["image/webp", 64, 48]);
		expect(asText(out.bytes)).not.toContain(PLANTED);
		expect(chunkTypes(out.bytes)).not.toContain("EXIF");
	});

	test("still WebP and a one-frame GIF", async () => {
		const stills = [await webp(40, 30), gif(40, 30, { frames: 1 })];
		for (const out of await Promise.all(stills.map((s) => prepareMedia(s)))) {
			expect([out.type, out.animated, out.width, out.height]).toEqual([
				"image/webp",
				false,
				40,
				30,
			]);
		}
	});

	test("an APNG is kept as its first frame, a still", async () => {
		const out = await prepareMedia(png(32, 32, { animated: true }));
		expect([out.type, out.animated]).toEqual(["image/webp", false]);
	});

	test("larger than the stored edge: scaled down, shape kept", async () => {
		const out = await prepareMedia(png(LIMITS.storedEdge * 2, 20));
		expect([out.width, out.height]).toEqual([LIMITS.storedEdge, 10]);
	});
});

describe("animations are kept as sent", () => {
	test("animated GIF: same frames, comment and foreign blocks gone", async () => {
		const input = gif(48, 32, { frames: 3, metadata: true });
		const out = await prepareMedia(input);
		expect(out).toMatchObject({
			animated: true,
			ext: "gif",
			height: 32,
			type: "image/gif",
			width: 48,
		});
		expect(asText(input)).toContain(PLANTED);
		expect(asText(out.bytes)).not.toContain(PLANTED);
		expect(asText(out.bytes)).toContain("NETSCAPE2.0");
		expect(readGif(out.bytes).frames).toBe(3);
		// Without metadata there is nothing to drop: the file is unchanged.
		const plain = gif(48, 32, { frames: 3 });
		expect((await prepareMedia(plain)).bytes).toEqual(plain);
	});

	test("animated WebP: frames kept, EXIF and XMP gone, flags cleared", async () => {
		const input = await animatedWebpOf(40, 24, { frames: 2, metadata: true });
		const out = await prepareMedia(input);
		expect(out).toMatchObject({
			animated: true,
			ext: "webp",
			height: 24,
			type: "image/webp",
			width: 40,
		});
		expect(asText(out.bytes)).not.toContain(PLANTED);
		const types = chunkTypes(out.bytes);
		expect(types.filter((type) => type === "ANMF")).toHaveLength(2);
		expect(types).not.toContain("EXIF");
		expect(types).not.toContain("XMP ");
		// VP8X flags: only the animation bit is left.
		expect(out.bytes[20]).toBe(0x02);
	});
});

describe("what is refused", () => {
	test("not a picture: 415", async () => {
		for (const { bytes, name } of NOT_PICTURES.filter(
			(entry) => entry.name !== "GIF"
		)) {
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time
			expect([name, ...(await refusal(bytes))]).toEqual([
				name,
				415,
				CODES.notAPicture,
			]);
		}
	});

	test("a GIF header with nothing behind it, or cut short: 422", async () => {
		const fake = NOT_PICTURES.find((entry) => entry.name === "GIF");
		expect(await refusal(fake?.bytes ?? new Uint8Array())).toEqual([
			422,
			CODES.unreadable,
		]);
		const whole = gif(16, 16);
		expect(await refusal(whole.subarray(0, whole.length - 20))).toEqual([
			422,
			CODES.unreadable,
		]);
	});

	test("over the still size: 413", async () => {
		expect(await refusal(pngSized(LIMITS.stillBytes + 1))).toEqual([
			413,
			CODES.tooLarge,
		]);
	});

	test("an animation over its own size: 413, a still that big is fine", async () => {
		const big = gif(8, 8, { padding: LIMITS.animatedBytes });
		expect(big.length).toBeGreaterThan(LIMITS.animatedBytes);
		expect(big.length).toBeLessThan(LIMITS.stillBytes);
		expect(await refusal(big)).toEqual([413, CODES.tooLarge]);
		const still = gif(8, 8, { frames: 1, padding: LIMITS.animatedBytes });
		expect((await prepareMedia(still)).type).toBe("image/webp");
	});

	test("too many pixels or too long a side: 422 by the header alone", async () => {
		for (const input of [
			pngClaiming(8000, 8000),
			pngClaiming(LIMITS.stillEdge + 1, 1),
			gif(LIMITS.animatedEdge + 1, 1),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time
			expect(await refusal(input)).toEqual([422, CODES.dimensions]);
		}
	});
});
