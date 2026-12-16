// Turns an uploaded file into the one the media bucket keeps. The type is read
// from the bytes (PNG, JPEG, WebP or GIF); the name and declared type are
// never trusted.
// - A still picture is decoded and written again as WebP, no larger than the
//   stored edge and without metadata (camera, GPS, ICC). Bun.Image applies
//   the EXIF orientation first, so a phone photo stays upright.
// - An animated GIF or WebP is kept as sent, less its metadata blocks; its
//   size is read from its header and it is opened once to prove it decodes.
// Nothing of the input is ever sent back: every refusal is a fixed message.

import { DomainError } from "@hype/contracts/errors";
import {
	MEDIA_UPLOAD_ERROR_CODES as CODES,
	MEDIA_UPLOAD_LIMITS as LIMITS,
	type MediaUploadType,
} from "@hype/contracts/media-uploads";
import { Image } from "bun";

import { isAnimated, sniffPicture } from "../page-background/sniff";
import { stripWebp } from "../page-background/webp-strip";
import { GifFormatError, isGif, readGif } from "./gif";
import { readAnimatedWebp, WebpFormatError } from "./webp-animated";

/** WebP quality of a stored still. */
const QUALITY = 85;

export class MediaUploadError extends DomainError {
	constructor(status: 413 | 415 | 422, code: string, message: string) {
		super(status, code, message);
		this.name = "MediaUploadError";
	}
}

const MB = 1024 * 1024;

export const refuse = {
	dimensions: (edge: number) =>
		new MediaUploadError(
			422,
			CODES.dimensions,
			`Use a picture of at most ${edge} pixels a side.`
		),
	notAPicture: () =>
		new MediaUploadError(
			415,
			CODES.notAPicture,
			"Use a PNG, JPG, WebP or GIF picture."
		),
	tooLarge: (animated: boolean) =>
		new MediaUploadError(
			413,
			CODES.tooLarge,
			animated
				? `An animated picture can be at most ${LIMITS.animatedBytes / MB} MB.`
				: `A picture can be at most ${LIMITS.stillBytes / MB} MB.`
		),
	unreadable: () =>
		new MediaUploadError(
			422,
			CODES.unreadable,
			"The picture is damaged and could not be read."
		),
};

/** Maps a Bun.Image rejection to a fixed refusal; anything else is rethrown. */
function codecRefusal(error: unknown): MediaUploadError {
	if (error instanceof MediaUploadError) {
		return error;
	}
	if (error instanceof GifFormatError || error instanceof WebpFormatError) {
		return refuse.unreadable();
	}
	switch ((error as { code?: unknown } | null)?.code) {
		case "ERR_IMAGE_TOO_MANY_PIXELS":
			return refuse.dimensions(LIMITS.stillEdge);
		case "ERR_IMAGE_UNKNOWN_FORMAT":
		case "ERR_IMAGE_FORMAT_UNSUPPORTED":
			return refuse.notAPicture();
		case "ERR_IMAGE_DECODE_FAILED":
			return refuse.unreadable();
		default:
			throw error;
	}
}

export interface PreparedMedia {
	animated: boolean;
	bytes: Uint8Array;
	/** File ending of the object name. */
	ext: "gif" | "webp";
	height: number;
	type: MediaUploadType;
	width: number;
}

type InputType = "image/gif" | "image/jpeg" | "image/png" | "image/webp";

const sniff = (bytes: Uint8Array): InputType | null =>
	sniffPicture(bytes) ?? (isGif(bytes) ? "image/gif" : null);

/** The animation without metadata, or null when it is a still. */
function readAnimation(
	input: Uint8Array,
	type: InputType
): { height: number; stripped: Uint8Array; width: number } | null {
	if (type === "image/gif") {
		const gif = readGif(input);
		return gif.frames > 1 ? gif : null;
	}
	if (type === "image/webp" && isAnimated(input, type)) {
		return readAnimatedWebp(input);
	}
	return null;
}

async function keepAnimation(
	input: Uint8Array,
	type: "image/gif" | "image/webp",
	animation: { height: number; stripped: Uint8Array; width: number }
): Promise<PreparedMedia> {
	if (input.length > LIMITS.animatedBytes) {
		throw refuse.tooLarge(true);
	}
	const { height, stripped, width } = animation;
	if (Math.max(width, height) > LIMITS.animatedEdge) {
		throw refuse.dimensions(LIMITS.animatedEdge);
	}
	// The first frame must open: a file that only looks like a GIF is refused.
	await new Image(stripped, { maxPixels: width * height }).metadata();
	return {
		animated: true,
		bytes: stripped,
		ext: type === "image/gif" ? "gif" : "webp",
		height,
		type,
		width,
	};
}

async function encodeStill(input: Uint8Array): Promise<PreparedMedia> {
	const header = await new Image(input, {
		maxPixels: LIMITS.stillPixels,
	}).metadata();
	if (Math.max(header.width, header.height) > LIMITS.stillEdge) {
		throw refuse.dimensions(LIMITS.stillEdge);
	}
	const encoded = await new Image(input, { maxPixels: LIMITS.stillPixels })
		.resize(LIMITS.storedEdge, LIMITS.storedEdge, {
			fit: "inside",
			withoutEnlargement: true,
		})
		.webp({ quality: QUALITY })
		.bytes();
	const webp = stripWebp(encoded);
	// Read back from the stored bytes: the rebuilt file must open.
	const { height, width } = await new Image(webp).metadata();
	return {
		animated: false,
		bytes: webp,
		ext: "webp",
		height,
		type: "image/webp",
		width,
	};
}

/** Checks and converts an upload; throws a MediaUploadError when refused. */
export async function prepareMedia(input: Uint8Array): Promise<PreparedMedia> {
	if (input.length > LIMITS.stillBytes) {
		throw refuse.tooLarge(false);
	}
	const type = sniff(input);
	if (!type) {
		throw refuse.notAPicture();
	}
	try {
		const animation = readAnimation(input, type);
		if (animation && (type === "image/gif" || type === "image/webp")) {
			return await keepAnimation(input, type, animation);
		}
		return await encodeStill(input);
	} catch (error) {
		throw codecRefusal(error);
	}
}
