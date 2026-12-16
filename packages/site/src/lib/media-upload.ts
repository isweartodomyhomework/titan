/**
 * The browser's side of picture uploads (`@hype/contracts/media-uploads`):
 * which files of a paste or a drop are pictures, a check before anything is
 * sent, the upload itself, and what to say when it fails. The server reads
 * the type from the bytes and has the last word on both.
 */
import {
	fetchWithTimeout,
	isUnauthorized,
	RequestTimeoutError,
} from "@hype/contracts/http-client";
import { IDEMPOTENCY_HEADER } from "@hype/contracts/idempotency";
import {
	MEDIA_UPLOAD_ACCEPT,
	MEDIA_UPLOAD_FIELD,
	MEDIA_UPLOAD_LIMITS,
	MEDIA_UPLOADS_PATH,
	type MediaUpload,
	type MediaUploadStatus,
} from "@hype/contracts/media-uploads";

import {
	ApiError,
	api,
	newIdempotencyKey,
	parseApiResponse,
} from "./api-client";

/** 8 MB on a slow phone connection needs longer than a normal request. */
const UPLOAD_TIMEOUT_MS = 180_000;
const MB = 1024 * 1024;

const ACCEPTED = new Set(MEDIA_UPLOAD_ACCEPT.split(","));

/** The limits in words, for the note under a picture field. */
export const PICTURE_UPLOAD_NOTE = `PNG, JPG, WebP or GIF, up to ${MEDIA_UPLOAD_LIMITS.stillBytes / MB} MB (${MEDIA_UPLOAD_LIMITS.animatedBytes / MB} MB when it moves).`;

/** Whether the server takes uploads; the same answer for everybody. */
export const mediaUploadStatusQuery = {
	queryFn: () => api.get<MediaUploadStatus>(`${MEDIA_UPLOADS_PATH}/status`),
	queryKey: ["media", "uploads", "status"],
	staleTime: 300_000,
} as const;

/** What is read of a paste or a drop. */
interface Transfer {
	files: ArrayLike<File>;
	getData: (type: string) => string;
}

/**
 * The picture files of a paste or a drop, or none when it is something else.
 * A cell copied from a spreadsheet or a word processor comes as text with a
 * picture of it: that is a paste of text. A picture copied from a web page
 * comes with its HTML only, so it counts as a picture.
 */
export function picturesOf(data: Transfer | null): File[] {
	if (!data || data.getData("text/plain").trim()) {
		return [];
	}
	return Array.from(data.files).filter((file) =>
		file.type.startsWith("image/")
	);
}

/** Why a file cannot be sent, or null. An unknown type is the server's call. */
export function pictureProblem(
	file: Pick<File, "size" | "type">
): string | null {
	if (file.type && !ACCEPTED.has(file.type)) {
		return "Use a PNG, JPG, WebP or GIF picture.";
	}
	if (file.size === 0) {
		return "This file is empty.";
	}
	if (file.size > MEDIA_UPLOAD_LIMITS.stillBytes) {
		return `This picture is too large. The limit is ${MEDIA_UPLOAD_LIMITS.stillBytes / MB} MB.`;
	}
	return null;
}

/** Why an upload failed, in words: the server's own reason when it gave one. */
export function uploadErrorText(error: unknown): string {
	if (isUnauthorized(error)) {
		return "Sign in to upload a picture.";
	}
	if (error instanceof ApiError && !error.code.startsWith("HTTP_")) {
		return error.message;
	}
	if (error instanceof RequestTimeoutError) {
		return "The upload took too long. Check your connection and try again.";
	}
	if (error instanceof PictureError) {
		return error.message;
	}
	return "The picture could not be uploaded. Try again.";
}

/** The file was refused before it was sent. */
export class PictureError extends Error {}

/** Send one picture and get back where it is served from. */
export async function uploadPicture(file: File): Promise<MediaUpload> {
	const problem = pictureProblem(file);
	if (problem) {
		throw new PictureError(problem);
	}
	const body = new FormData();
	body.set(MEDIA_UPLOAD_FIELD, file);
	const res = await fetchWithTimeout(
		fetch,
		MEDIA_UPLOADS_PATH,
		{
			body,
			credentials: "include",
			headers: {
				Accept: "application/json",
				[IDEMPOTENCY_HEADER]: newIdempotencyKey(),
			},
			method: "POST",
		},
		UPLOAD_TIMEOUT_MS
	);
	return parseApiResponse<MediaUpload>(res);
}
