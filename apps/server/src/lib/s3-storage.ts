// Upload storage on an S3-compatible bucket (Cloudflare R2 in production,
// MinIO in a local run) through Bun's own S3 client: no SDK. Same three
// methods as the GridFS driver (./upload-storage.ts), so a caller can move
// between them. The picture uploads (services/media) use it; screenshot
// submissions (#572) can use the same bucket under their own prefix.
import { S3Client } from "bun";

import type { UploadStorage } from "./upload-storage";

export interface S3StorageConfig {
	accessKeyId: string;
	bucket: string;
	/** The S3 API address, e.g. https://<account>.r2.cloudflarestorage.com. */
	endpoint: string;
	secretAccessKey: string;
}

/** An object name may hold letters, digits, `/`, `-`, `_` and `.` only. */
const SAFE_KEY = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,199}$/;
const DOT_SEGMENT = /(^|\/)\.\.?(\/|$)/;

/** Refuses any key that is not a plain relative object name. */
export function assertSafeKey(key: string): void {
	if (!SAFE_KEY.test(key) || DOT_SEGMENT.test(key)) {
		throw new Error(`Upload storage: bad object name "${key}"`);
	}
}

/** S3 "no such key" from a read (already gone: null). */
const isMissing = (error: unknown): boolean => {
	const code = (error as { code?: unknown } | null)?.code;
	return code === "NoSuchKey" || code === "ERR_S3_FILE_NOT_FOUND";
};

/** A bucket as upload storage. */
export function s3Storage(config: S3StorageConfig): UploadStorage {
	const client = new S3Client({
		accessKeyId: config.accessKeyId,
		bucket: config.bucket,
		endpoint: config.endpoint,
		secretAccessKey: config.secretAccessKey,
	});
	return {
		async delete(key) {
			assertSafeKey(key);
			try {
				await client.delete(key);
			} catch (error) {
				if (!isMissing(error)) {
					throw error;
				}
			}
		},
		async get(key) {
			assertSafeKey(key);
			try {
				return new Uint8Array(await client.file(key).arrayBuffer());
			} catch (error) {
				if (isMissing(error)) {
					return null;
				}
				throw error;
			}
		},
		async put(key, bytes, meta) {
			assertSafeKey(key);
			await client.write(key, bytes, { type: meta.contentType });
		},
	};
}
