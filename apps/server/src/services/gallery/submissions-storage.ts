// Where screenshot submissions keep their files: two buckets behind the
// shared upload interface (lib/upload-storage.ts).
//   pending  a private bucket (MEDIA_S3_PENDING_BUCKET): the cleaned upload
//            until staff decide; the bucket deletes files after 7 days
//   media    the public media bucket (services/media/storage.ts, MEDIA_S3_*):
//            the accepted picture's widths and original, in the gallery
//            layout (./images-keys.ts)
// In development and the tests two GridFS buckets stand in when a setting is
// missing. Production stays closed instead: nothing would be public at the
// right address.

import { ENV } from "../../env.server";
import { s3Storage } from "../../lib/s3-storage";
import { gridFsStorage, type UploadStorage } from "../../lib/upload-storage";
import { type MediaEnv, mediaBucketFromEnv } from "../media/storage";

/** Pending object of a submission: never public, never guessable from the wall key. */
export const pendingKey = (submissionId: string) =>
	`submissions/${submissionId}.webp`;

export interface SubmissionsEnv extends MediaEnv {
	MEDIA_S3_PENDING_BUCKET?: string;
}

export interface SubmissionStores {
	media: UploadStorage;
	/** Public address of a media object, null when media is not public (GridFS). */
	mediaUrl: (key: string) => string | null;
	pending: UploadStorage;
}

/**
 * The buckets the config describes, or null when any part is missing. The
 * pending bucket must not be the media bucket: that one is public, and a
 * screenshot waits unseen until staff accept it.
 */
export function submissionStoresFromEnv(
	env: SubmissionsEnv
): SubmissionStores | null {
	const media = mediaBucketFromEnv(env);
	const bucket = env.MEDIA_S3_PENDING_BUCKET?.trim();
	if (!(media && bucket) || bucket === env.MEDIA_S3_BUCKET?.trim()) {
		return null;
	}
	return {
		media: media.storage,
		mediaUrl: media.publicUrl,
		pending: s3Storage({
			accessKeyId: env.MEDIA_S3_ACCESS_KEY_ID?.trim() ?? "",
			bucket,
			endpoint: env.MEDIA_S3_ENDPOINT?.trim() ?? "",
			secretAccessKey: env.MEDIA_S3_SECRET_ACCESS_KEY?.trim() ?? "",
		}),
	};
}

const gridFsStores = (): SubmissionStores => ({
	media: gridFsStorage("gallery_media"),
	mediaUrl: () => null,
	pending: gridFsStorage("gallery_pending"),
});

let cached: SubmissionStores | null | undefined;

/**
 * The buckets, or null when submissions are closed (production without the
 * settings). Read once per process.
 */
export function submissionStores(): SubmissionStores | null {
	if (cached === undefined) {
		cached =
			submissionStoresFromEnv(ENV as SubmissionsEnv) ??
			(ENV.NODE_ENV === "production" ? null : gridFsStores());
	}
	return cached;
}

/** Tests: use these buckets (null = closed); `undefined` reads the env again. */
export function setSubmissionStores(
	stores: SubmissionStores | null | undefined
): void {
	cached = stores;
}
