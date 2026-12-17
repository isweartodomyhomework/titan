// When screenshot submissions are open: only with every media setting and a
// private bucket of their own (./submissions-storage.ts).
import { expect, test } from "bun:test";

import { pendingKey, submissionStoresFromEnv } from "./submissions-storage";

const media = {
	MEDIA_PUBLIC_URL: "https://media.example.test",
	MEDIA_S3_ACCESS_KEY_ID: "id",
	MEDIA_S3_BUCKET: "public-media",
	MEDIA_S3_ENDPOINT: "https://s3.example.test",
	MEDIA_S3_SECRET_ACCESS_KEY: "secret",
};

test("open with the media settings and a bucket for what waits", () => {
	const stores = submissionStoresFromEnv({
		...media,
		MEDIA_S3_PENDING_BUCKET: "private-pending",
	});
	expect(stores?.mediaUrl("gallery/weare/480/a.webp")).toBe(
		"https://media.example.test/gallery/weare/480/a.webp"
	);
});

test("closed without the pending bucket, or when it is the public one", () => {
	expect(submissionStoresFromEnv(media)).toBeNull();
	expect(
		submissionStoresFromEnv({ ...media, MEDIA_S3_PENDING_BUCKET: "  " })
	).toBeNull();
	expect(
		submissionStoresFromEnv({
			...media,
			MEDIA_S3_PENDING_BUCKET: " public-media ",
		})
	).toBeNull();
});

test("closed when any media setting is missing", () => {
	for (const name of Object.keys(media)) {
		expect(
			submissionStoresFromEnv({
				...media,
				MEDIA_S3_PENDING_BUCKET: "private-pending",
				[name]: "",
			})
		).toBeNull();
	}
});

test("the pending name is the submission's id, not the wall key", () => {
	expect(pendingKey("abc")).toBe("submissions/abc.webp");
});
