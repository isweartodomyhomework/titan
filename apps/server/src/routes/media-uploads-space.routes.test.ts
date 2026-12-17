// HTTP checks of the limit for all uploaded pictures together: uploads are
// off without one, simultaneous uploads never pass it, a removed or refused
// picture gives its space back, and admins hear once that it is nearly full.
import { beforeEach, describe, expect, test } from "bun:test";

import { MEDIA_UPLOAD_ERROR_CODES as CODES } from "@hype/contracts/media-uploads";

import { uploadsCapFromEnv } from "../services/media/space";
import {
	call,
	db,
	expectError,
	failures,
	keyOf,
	makeUser,
	objects,
	registerMediaUploadSuite,
	remove,
	setCap,
	setUploadsSetUp,
	upload,
	uploaded,
} from "../services/media/testing/kit";
import { png } from "../services/page-background/testing/pictures";

registerMediaUploadSuite();

/** Bytes the usage document holds. */
const used = async (): Promise<number> =>
	(await db.MediaUsageModel.findById("uploads").lean())?.bytes ?? 0;

/** Bytes of the objects in the bucket. */
const stored = (): number =>
	[...objects.values()].reduce((sum, { bytes }) => sum + bytes.length, 0);

const notices = () =>
	db.NotificationModel.find({ type: "media.uploads-almost-full" }).lean();

/** The stored size of `png(16, 16)`, which every picture here is. */
let one = 0;

beforeEach(async () => {
	await Promise.all([
		db.MediaUsageModel.deleteMany({}),
		db.MediaUploadModel.deleteMany({}),
		db.NotificationModel.deleteMany({}),
	]);
	const user = await makeUser();
	const probe = await uploaded(user, png(16, 16));
	one = probe.bytes;
	await remove(user, probe.id);
});

describe("the setting", () => {
	test("in megabytes of a million bytes; unset, zero or nonsense is no limit", () => {
		expect(uploadsCapFromEnv({ MEDIA_UPLOADS_CAP_MB: 500 })).toBe(500_000_000);
		expect(uploadsCapFromEnv({ MEDIA_UPLOADS_CAP_MB: "2" })).toBe(2_000_000);
		for (const value of [undefined, "", 0, "0", -5, "lots"]) {
			expect([
				value,
				uploadsCapFromEnv({ MEDIA_UPLOADS_CAP_MB: value }),
			]).toEqual([value, null]);
		}
	});

	test("a bucket without a limit: off, but a picture can be removed", async () => {
		const user = await makeUser();
		const picture = await uploaded(user, png(16, 16));
		setCap(null);
		const status = await (await call("GET", "/status")).json();
		expect(status).toMatchObject({ enabled: false });
		await expectError(await upload(user, png(16, 16)), 503, CODES.notSetUp);
		expect((await remove(user, picture.id)).status).toBe(200);
		expect(await used()).toBe(0);
	});

	test("a limit without a bucket: off", async () => {
		setUploadsSetUp(false);
		const status = await (await call("GET", "/status")).json();
		expect(status).toMatchObject({ enabled: false });
	});
});

describe("at the limit", () => {
	test("503 MEDIA_STORAGE_FULL with what to do; nothing is kept", async () => {
		const user = await makeUser();
		setCap(one * 2);
		await uploaded(user, png(16, 16));
		await uploaded(user, png(16, 16));
		const message = await expectError(
			await upload(user, png(16, 16)),
			503,
			CODES.storageFull
		);
		expect(message).toContain("link");
		expect(objects.size).toBe(2);
		expect(await used()).toBe(one * 2);
		expect(await db.MediaUploadModel.countDocuments({ userId: user.id })).toBe(
			2
		);
	});

	test("sent at the same time: as many as fit, never more", async () => {
		const users = await Promise.all(
			Array.from({ length: 4 }, () => makeUser())
		);
		setCap(one * 5);
		const answers = await Promise.all(
			users.flatMap((user) => [
				upload(user, png(16, 16)),
				upload(user, png(16, 16)),
				upload(user, png(16, 16)),
			])
		);
		const codes = answers.map((res) => res.status).sort();
		expect(codes).toEqual([
			...new Array(5).fill(201),
			...new Array(7).fill(503),
		]);
		expect(objects.size).toBe(5);
		expect(stored()).toBe(one * 5);
		expect(await used()).toBe(one * 5);
	});

	test("a removed picture makes room, once", async () => {
		const user = await makeUser();
		setCap(one * 2);
		const first = await uploaded(user, png(16, 16));
		await uploaded(user, png(16, 16));
		await Promise.all([remove(user, first.id), remove(user, first.id)]);
		expect(await used()).toBe(one);
		await uploaded(user, png(16, 16));
		await expectError(await upload(user, png(16, 16)), 503, CODES.storageFull);
	});

	test("a picture the bucket refuses gives its space back", async () => {
		const user = await makeUser();
		setCap(one);
		failures.put = true;
		await expectError(
			await upload(user, png(16, 16)),
			502,
			CODES.storageFailed
		);
		expect(await used()).toBe(0);
		failures.put = false;
		await uploaded(user, png(16, 16));
	});

	test("the first count takes in the pictures already there", async () => {
		const user = await makeUser();
		const kept = await uploaded(user, png(16, 16));
		const gone = await uploaded(user, png(16, 16));
		await remove(user, gone.id);
		await db.MediaUsageModel.deleteMany({});
		setCap(one * 2);
		await uploaded(user, png(16, 16));
		expect(await used()).toBe(one * 2);
		expect(objects.has(keyOf(kept))).toBe(true);
		await expectError(await upload(user, png(16, 16)), 503, CODES.storageFull);
	});
});

describe("the notice to staff", () => {
	test("every admin once at 80%, again only after it fell below 70%", async () => {
		const admin = await makeUser("admin");
		const mod = await makeUser("mod");
		const user = await makeUser();
		setCap(one * 10 - 1);
		const pictures = await Promise.all(
			Array.from({ length: 7 }, () => uploaded(user, png(16, 16)))
		);
		expect(await notices()).toHaveLength(0);
		const eighth = await uploaded(user, png(16, 16));
		const first = await notices();
		const told = first.map((row) => String(row.recipientId));
		expect(told).toContain(admin.id);
		expect(told).not.toContain(mod.id);
		expect(told).not.toContain(user.id);
		expect(new Set(told).size).toBe(told.length);
		expect(first[0]?.message).toContain("80%");

		// Around the mark: no second notice.
		await uploaded(user, png(16, 16));
		await remove(user, eighth.id);
		await uploaded(user, png(16, 16));
		expect(await notices()).toHaveLength(first.length);

		// Well below it and back: a new crossing.
		await Promise.all(
			pictures.slice(0, 3).map((picture) => remove(user, picture.id))
		);
		await Promise.all(
			Array.from({ length: 3 }, () => uploaded(user, png(16, 16)))
		);
		expect(await notices()).toHaveLength(first.length * 2);
	});

	test("sent at the same time: still one notice each", async () => {
		await makeUser("admin");
		const users = await Promise.all([makeUser(), makeUser()]);
		setCap(one * 10 - 1);
		await Promise.all(
			users.flatMap((user) =>
				Array.from({ length: 5 }, () => upload(user, png(16, 16)))
			)
		);
		const told = (await notices()).map((row) => String(row.recipientId));
		expect(told.length).toBeGreaterThan(0);
		expect(new Set(told).size).toBe(told.length);
	});
});
