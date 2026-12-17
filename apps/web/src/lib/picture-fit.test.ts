/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { MEDIA_UPLOAD_LIMITS } from "@hype/contracts/media-uploads";

import { PictureError } from "@/lib/picture-error";
import {
	FIT_STEPS,
	fitPicture,
	fitSize,
	pictureKind,
	type ReadFile,
} from "@/lib/picture-fit";

const { animatedBytes, stillBytes } = MEDIA_UPLOAD_LIMITS;

const bytes = (text: string) =>
	Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const JPEG = bytes("\xFF\xD8\xFF\xE1");
const PNG = bytes("\x89PNG\r\n\x1A\n");
const GIF = bytes("GIF89a");
const HEIC = bytes("\0\0\0\x18ftypheic");
const webp = (flags: number) =>
	bytes(`RIFF\0\0\0\0WEBPVP8X\x0A\0\0\0${String.fromCharCode(flags)}`);

/** A file that starts with `head` and is `size` bytes long. */
const file = (
	head: Uint8Array<ArrayBuffer>,
	size: number,
	name = "photo.jpg"
) => new File([head, new Uint8Array(size - head.length)], name);

/** A browser that reads a `width` x `height` picture; `sizes` are its copies. */
function browser(width: number, height: number, sizes: number[] = []) {
	const drawn: string[] = [];
	let closed = 0;
	const read: ReadFile = () =>
		Promise.resolve({
			close: () => {
				closed += 1;
			},
			draw: ({ width: w, height: h, quality }) => {
				const size = sizes[drawn.length] ?? 1000;
				drawn.push(`${w}x${h}@${quality}`);
				return Promise.resolve(
					new Blob([new Uint8Array(size)], { type: "image/webp" })
				);
			},
			height,
			width,
		});
	return { closed: () => closed, drawn, read };
}

const unread: ReadFile = () => Promise.reject(new Error("unreadable"));

const refusal = async (work: Promise<unknown>) => {
	const error = await work.then(
		() => null,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(PictureError);
	return (error as PictureError).message;
};

describe("what the bytes say", () => {
	test("the four types, whatever the name says", () => {
		expect(pictureKind(JPEG)).toEqual({ animated: false, type: "image/jpeg" });
		expect(pictureKind(PNG)).toEqual({ animated: false, type: "image/png" });
		expect(pictureKind(GIF)).toEqual({ animated: true, type: "image/gif" });
		expect(pictureKind(webp(0))).toEqual({
			animated: false,
			type: "image/webp",
		});
	});

	test("a WebP with the animation flag moves", () => {
		expect(pictureKind(webp(0x02)).animated).toBe(true);
		expect(pictureKind(webp(0x10)).animated).toBe(false);
	});

	test("anything else is unknown", () => {
		expect(pictureKind(HEIC).type).toBeNull();
		expect(pictureKind(new Uint8Array()).type).toBeNull();
	});
});

describe("the size it is drawn at", () => {
	test("the longer side fits and the shape stays", () => {
		expect(fitSize(8000, 6000, 4096)).toEqual({ height: 3072, width: 4096 });
		expect(fitSize(3000, 4000, 2048)).toEqual({ height: 2048, width: 1536 });
	});

	test("never larger, never nothing", () => {
		expect(fitSize(800, 600, 4096)).toEqual({ height: 600, width: 800 });
		expect(fitSize(20_000, 2, 2048)).toEqual({ height: 1, width: 2048 });
	});
});

describe("a still picture", () => {
	test("one inside the limits goes out as it is", async () => {
		const photo = file(JPEG, 5000);
		const { closed, drawn, read } = browser(4000, 3000);
		expect(await fitPicture(photo, read)).toBe(photo);
		expect(drawn).toEqual([]);
		expect(closed()).toBe(1);
	});

	test("a large phone photo is made smaller, with the right name", async () => {
		const { closed, drawn, read } = browser(8064, 6048);
		const sent = await fitPicture(
			file(JPEG, stillBytes + 1, "IMG_0001.JPG"),
			read
		);
		expect(sent.name).toBe("IMG_0001.webp");
		expect(sent.type).toBe("image/webp");
		expect(sent.size).toBe(1000);
		expect(drawn).toEqual(["4096x3072@0.85"]);
		expect(closed()).toBe(1);
	});

	test("few bytes but too many pixels: made smaller too", async () => {
		const { drawn, read } = browser(20_000, 10_000);
		await fitPicture(file(PNG, 5000), read);
		expect(drawn).toEqual(["4096x2048@0.85"]);
	});

	test("smaller and smaller until it fits", async () => {
		const over = stillBytes + 1;
		const { drawn, read } = browser(8000, 8000, [over, over, 900]);
		const sent = await fitPicture(file(PNG, over), read);
		expect(sent.size).toBe(900);
		expect(drawn).toEqual([
			"4096x4096@0.85",
			"4096x4096@0.75",
			"3072x3072@0.8",
		]);
	});

	test("never small enough: says to crop it", async () => {
		const over = stillBytes + 1;
		const { closed, drawn, read } = browser(
			8000,
			8000,
			FIT_STEPS.map(() => over)
		);
		expect(await refusal(fitPicture(file(PNG, over), read))).toContain("Crop");
		expect(drawn).toHaveLength(FIT_STEPS.length);
		expect(closed()).toBe(1);
	});

	test("a HEIC photo the browser can read is sent as a copy", async () => {
		const { read } = browser(4032, 3024);
		const sent = await fitPicture(file(HEIC, 5000, "IMG_2.HEIC"), read);
		expect(sent.name).toBe("IMG_2.webp");
	});
});

describe("a picture the browser cannot read", () => {
	test("inside the limit the server has a look", async () => {
		const photo = file(PNG, 5000);
		expect(await fitPicture(photo, unread)).toBe(photo);
	});

	test("too large, or of another kind: says what to do", async () => {
		const large = fitPicture(file(JPEG, stillBytes + 1), unread);
		expect(await refusal(large)).toContain("Save it as a JPG or PNG");
		const heic = fitPicture(file(HEIC, 5000), unread);
		expect(await refusal(heic)).toContain("Save it as a JPG or PNG");
	});
});

describe("an animation", () => {
	test("is never drawn again", async () => {
		const { drawn, read } = browser(9000, 9000);
		for (const head of [GIF, webp(0x02)]) {
			const moving = file(head, animatedBytes);
			// biome-ignore lint/performance/noAwaitInLoops: two files, one after the other
			expect(await fitPicture(moving, read)).toBe(moving);
		}
		expect(drawn).toEqual([]);
	});

	test("over its limit: the limit, and what to do", async () => {
		const { read } = browser(400, 400);
		const text = await refusal(fitPicture(file(GIF, animatedBytes + 1), read));
		expect(text).toContain("5 MB");
		expect(text).toContain("shorter or smaller");
	});
});
