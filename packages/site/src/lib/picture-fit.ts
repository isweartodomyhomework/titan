/**
 * Makes a still picture fit the upload limits in the browser: a large phone
 * photo is drawn smaller and saved as WebP before it is sent, the right way
 * up. An animation is never drawn again (it would lose its movement), so it
 * keeps its limit. Loaded on demand by `uploadPicture`, never with a page.
 */
import {
	MEDIA_UPLOAD_LIMITS as LIMITS,
	MEDIA_UPLOAD_ACCEPT,
} from "@hype/contracts/media-uploads";

import { PictureError } from "./picture-error";

const MB = 1024 * 1024;
const ACCEPTED = new Set(MEDIA_UPLOAD_ACCEPT.split(","));

/**
 * What to try, best first, until one fits. 4096 is the longest side the
 * server keeps, and 4096 x 4096 the largest canvas an iPhone draws.
 */
export const FIT_STEPS = [
	{ edge: 4096, quality: 0.85 },
	{ edge: 4096, quality: 0.75 },
	{ edge: 3072, quality: 0.8 },
	{ edge: 2048, quality: 0.8 },
	{ edge: 1600, quality: 0.7 },
] as const;

/** A picture the browser has read, ready to be drawn. */
export interface ReadPicture {
	close: () => void;
	/**
	 * The picture at this size, or null when the browser cannot. It is PNG
	 * when asked for one, else WebP, or JPEG where WebP cannot be written.
	 */
	draw: (size: {
		height: number;
		quality: number;
		width: number;
	}) => Promise<Blob | null>;
	height: number;
	width: number;
}

/** Reads a picture; rejects when the browser cannot. */
export type ReadFile = (file: File) => Promise<ReadPicture>;

const ascii = (bytes: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...bytes.subarray(from, to));

/** What the first bytes say: the type, and whether it may be an animation. */
export function pictureKind(head: Uint8Array): {
	animated: boolean;
	type: string | null;
} {
	if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
		return { animated: false, type: "image/jpeg" };
	}
	if (head[0] === 0x89 && ascii(head, 1, 4) === "PNG") {
		return { animated: false, type: "image/png" };
	}
	// A GIF counts as moving: a still one of this size is not worth a decoder.
	if (ascii(head, 0, 4) === "GIF8") {
		return { animated: true, type: "image/gif" };
	}
	if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP") {
		// The extended header has a flag for an animation.
		const flags = ascii(head, 12, 16) === "VP8X" ? (head[20] ?? 0) : 0;
		// biome-ignore lint/suspicious/noBitwiseOperators: a flag of the file format
		return { animated: (flags & 0x02) !== 0, type: "image/webp" };
	}
	return { animated: false, type: null };
}

/** `width` x `height` with the longer side at most `edge`. */
export function fitSize(width: number, height: number, edge: number) {
	const scale = Math.min(1, edge / Math.max(width, height));
	return {
		height: Math.max(1, Math.round(height * scale)),
		width: Math.max(1, Math.round(width * scale)),
	};
}

const tooManyPixels = ({ width, height }: ReadPicture) =>
	width * height > LIMITS.stillPixels ||
	Math.max(width, height) > LIMITS.stillEdge;

const UNREADABLE =
	"This browser cannot read the picture. Save it as a JPG or PNG and try again.";

const ENDING_RE = /\.[^.]*$/;
const ENDINGS: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
};

async function drawFitting(picture: ReadPicture, name: string): Promise<File> {
	let last = "";
	for (const { edge, quality } of FIT_STEPS) {
		const size = fitSize(picture.width, picture.height, edge);
		const step = `${size.width}x${size.height}@${quality}`;
		if (step === last) {
			continue;
		}
		last = step;
		// biome-ignore lint/performance/noAwaitInLoops: the next size is tried only when this one is too large
		const blob = await picture.draw({ ...size, quality });
		if (blob && blob.size > 0 && blob.size <= LIMITS.stillBytes) {
			const ending = ENDINGS[blob.type] ?? "webp";
			const base = name.replace(ENDING_RE, "") || "picture";
			return new File([blob], `${base}.${ending}`, { type: blob.type });
		}
	}
	throw new PictureError(
		"This picture is still too large after making it smaller. Crop it or save it smaller, then try again."
	);
}

/**
 * The file to send: itself when it fits, a smaller copy when it does not.
 * Throws a {@link PictureError} that says what to do when neither works.
 */
export async function fitPicture(
	file: File,
	read: ReadFile = readInBrowser
): Promise<File> {
	const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
	const { animated, type } = pictureKind(head);
	if (animated) {
		if (file.size > LIMITS.animatedBytes) {
			throw new PictureError(
				`This moving picture is too large. The limit for a GIF or an animation is ${LIMITS.animatedBytes / MB} MB. Make it shorter or smaller and try again.`
			);
		}
		return file;
	}
	// One of the types the server takes, by its bytes: the name may be wrong.
	const taken = type !== null && ACCEPTED.has(type);
	let picture: ReadPicture;
	try {
		picture = await read(file);
	} catch (cause) {
		if (taken && file.size <= LIMITS.stillBytes) {
			// The server reads more than some browsers do, and has the last word.
			return file;
		}
		throw new PictureError(UNREADABLE, { cause });
	}
	try {
		if (taken && file.size <= LIMITS.stillBytes && !tooManyPixels(picture)) {
			return file;
		}
		return await drawFitting(picture, file.name);
	} finally {
		picture.close();
	}
}

/** Whether any of it is see-through, from a small copy. */
function seeThrough(image: CanvasImageSource): boolean {
	const canvas = document.createElement("canvas");
	canvas.width = 64;
	canvas.height = 64;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) {
		return false;
	}
	context.drawImage(image, 0, 0, 64, 64);
	const { data } = context.getImageData(0, 0, 64, 64);
	for (let i = 3; i < data.length; i += 4) {
		if ((data[i] ?? 255) < 250) {
			return true;
		}
	}
	return false;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
	new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Through an <img>, which turns a photo upright by its own orientation note:
 * its size and what is drawn of it are as the photo is seen.
 */
async function readInBrowser(file: File): Promise<ReadPicture> {
	const address = URL.createObjectURL(file);
	const image = new Image();
	const close = () => {
		image.src = "";
		URL.revokeObjectURL(address);
	};
	try {
		await new Promise<void>((resolve, reject) => {
			image.onload = () => resolve();
			image.onerror = () => reject(new Error("unreadable"));
			image.src = address;
		});
		if (!(image.naturalWidth && image.naturalHeight)) {
			throw new Error("unreadable");
		}
	} catch (error) {
		close();
		throw error;
	}
	let clear: boolean | undefined;
	return {
		close,
		draw: async ({ width, height, quality }) => {
			const canvas = document.createElement("canvas");
			canvas.width = width;
			canvas.height = height;
			try {
				const context = canvas.getContext("2d");
				if (!context) {
					return null;
				}
				context.imageSmoothingQuality = "high";
				context.drawImage(image, 0, 0, width, height);
				const webp = await toBlob(canvas, "image/webp", quality);
				// Safari cannot write WebP and hands back a PNG instead.
				if (webp?.type === "image/webp") {
					return webp;
				}
				clear ??= seeThrough(image);
				return clear ? webp : await toBlob(canvas, "image/jpeg", quality);
			} catch {
				return null;
			} finally {
				// An iPhone counts every canvas until it is made small.
				canvas.width = 0;
				canvas.height = 0;
			}
		},
		height: image.naturalHeight,
		width: image.naturalWidth,
	};
}
