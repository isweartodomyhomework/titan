// What a file sent with a ticket is, from its bytes: PNG, JPEG, GIF, WebP,
// MP4, MOV, WebM, or plain text (logs and configs). Everything else is null
// and is not kept. The name only matters for text, which has no signature.
import { sniffImage } from "../updates/media";

export interface FileType {
	contentType: string;
	extension: string;
}

const IMAGES = {
	"image/gif": "gif",
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
} as const;

/** MP4 brands of real video files (not HEIC/AVIF pictures or M4A sound). */
const MP4_BRANDS = /^(avc1|dash|iso[0-9m]|isom|mmp4|mp4[0-9]|M4V |MSNV)$/;
const WEBM_MAGIC = [0x1a, 0x45, 0xdf, 0xa3] as const;
/** The document type sits in the first bytes of the header. */
const WEBM_HEADER_BYTES = 64;

const TEXT_NAME = /\.(cfg|json|log|txt)$/i;
/** Control characters other than tab, line feed and carriage return. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: that is what it looks for
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const ascii = (bytes: Uint8Array, from: number, to: number) =>
	String.fromCharCode(...bytes.subarray(from, to));

function videoType(bytes: Uint8Array): FileType | null {
	if (ascii(bytes, 4, 8) === "ftyp") {
		const brand = ascii(bytes, 8, 12);
		if (brand === "qt  ") {
			return { contentType: "video/quicktime", extension: "mov" };
		}
		return MP4_BRANDS.test(brand)
			? { contentType: "video/mp4", extension: "mp4" }
			: null;
	}
	const webm =
		WEBM_MAGIC.every((byte, i) => bytes[i] === byte) &&
		ascii(bytes, 0, WEBM_HEADER_BYTES).includes("webm");
	return webm ? { contentType: "video/webm", extension: "webm" } : null;
}

function isPlainText(bytes: Uint8Array): boolean {
	try {
		const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
		return !CONTROL.test(text);
	} catch {
		return false;
	}
}

export function fileTypeOf(bytes: Uint8Array, name: string): FileType | null {
	if (bytes.length === 0) {
		return null;
	}
	const image = sniffImage(bytes);
	if (image) {
		return { contentType: image, extension: IMAGES[image] };
	}
	const video = videoType(bytes);
	if (video) {
		return video;
	}
	return TEXT_NAME.test(name) && isPlainText(bytes)
		? { contentType: "text/plain; charset=utf-8", extension: "txt" }
		: null;
}
