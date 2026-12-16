// The S3 driver of upload storage and the media bucket config. The object
// name check and the config always run; the round trip runs against a real
// S3-compatible bucket (MinIO in a pool run) when MEDIA_TEST_S3_ENDPOINT,
// MEDIA_TEST_S3_ACCESS_KEY_ID, MEDIA_TEST_S3_SECRET_ACCESS_KEY and
// MEDIA_TEST_S3_BUCKET are set, and is skipped otherwise.
import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";

import { setTestEnv, testEnvOverride } from "../testing/test-env";

setTestEnv({ JOBS_ENABLED: "false" });

const { assertSafeKey, s3Storage } = await import("./s3-storage");
const { mediaBucketFromEnv, publicUrlOf } = await import(
	"../services/media/storage"
);

describe("object names", () => {
	test("plain names pass", () => {
		for (const key of [
			"uploads/65f0a1b2c3d4e5f6a7b8c9d0.webp",
			"a",
			"x/y_z-1.gif",
		]) {
			expect(() => assertSafeKey(key)).not.toThrow();
		}
	});

	test("paths out of the folder, odd characters and long names are refused", () => {
		for (const key of [
			"",
			"/uploads/a.webp",
			"uploads/../secret",
			"uploads/./a",
			"..",
			"uploads/a b.webp",
			"uploads/a?.webp",
			"uploads\\a.webp",
			`uploads/${"a".repeat(200)}`,
		]) {
			expect(() => assertSafeKey(key)).toThrow();
		}
	});
});

describe("media bucket config", () => {
	const keys = {
		MEDIA_PUBLIC_URL: "https://cdn.example.test/media//",
		MEDIA_S3_ACCESS_KEY_ID: "id",
		MEDIA_S3_BUCKET: "pictures",
		MEDIA_S3_ENDPOINT: "https://s3.example.test",
		MEDIA_S3_SECRET_ACCESS_KEY: "secret",
	};

	test("nothing set, or any one of the five missing: not set up", () => {
		expect(mediaBucketFromEnv({})).toBeNull();
		for (const name of Object.keys(keys)) {
			expect([name, mediaBucketFromEnv({ ...keys, [name]: " " })]).toEqual([
				name,
				null,
			]);
		}
	});

	test("the public address comes from MEDIA_PUBLIC_URL, slashes trimmed", () => {
		const bucket = mediaBucketFromEnv(keys);
		expect(bucket?.publicUrl("uploads/a.gif")).toBe(
			"https://cdn.example.test/media/uploads/a.gif"
		);
		expect(publicUrlOf("https://x.test", "k")).toBe("https://x.test/k");
	});
});

const live = {
	accessKeyId: testEnvOverride("MEDIA_TEST_S3_ACCESS_KEY_ID") ?? "",
	bucket: testEnvOverride("MEDIA_TEST_S3_BUCKET") ?? "",
	endpoint: testEnvOverride("MEDIA_TEST_S3_ENDPOINT") ?? "",
	secretAccessKey: testEnvOverride("MEDIA_TEST_S3_SECRET_ACCESS_KEY") ?? "",
};
const hasBucket = Object.values(live).every((value) => value !== "");

describe.if(hasBucket)("round trip on a real bucket", () => {
	test("put, get, delete; a missing object is null and deleting it is fine", async () => {
		const storage = s3Storage(live);
		const key = `uploads/test-${randomUUID()}.webp`;
		const bytes = new Uint8Array([1, 2, 3, 4, 5]);
		await storage.put(key, bytes, { contentType: "image/webp" });
		expect(await storage.get(key)).toEqual(bytes);
		await storage.delete(key);
		expect(await storage.get(key)).toBeNull();
		await storage.delete(key);
	});
});
