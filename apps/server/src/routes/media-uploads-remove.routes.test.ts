// HTTP checks of DELETE /api/media/uploads/:id: the uploader and staff may
// remove a picture, nobody else; the object leaves the bucket, the row stays
// marked removed; staff removing another player's picture is logged.
import { describe, expect, test } from "bun:test";

import { MEDIA_UPLOAD_ERROR_CODES as CODES } from "@hype/contracts/media-uploads";
import { mediaUploadRemovedSchema } from "@hype/contracts/media-uploads-schemas";

import {
	ban,
	call,
	db,
	exhaustLimit,
	expectError,
	keyOf,
	makeUser,
	objects,
	registerMediaUploadSuite,
	remove,
	uploaded,
} from "../services/media/testing/kit";
import { png } from "../services/page-background/testing/pictures";

registerMediaUploadSuite();

/** A fresh player with one stored picture. */
async function ownerWithPicture() {
	const owner = await makeUser();
	const picture = await uploaded(owner, png(24, 24));
	return { key: keyOf(picture), owner, picture };
}

describe("who may remove", () => {
	test("the uploader: 200, object gone, row kept as removed", async () => {
		const { key, owner, picture } = await ownerWithPicture();
		const res = await remove(owner, picture.id);
		expect(res.status).toBe(200);
		expect(mediaUploadRemovedSchema.parse(await res.json())).toEqual({
			removed: true,
		});
		expect(objects.has(key)).toBe(false);
		const row = await db.MediaUploadModel.findOne({ key }).lean();
		expect(row?.removedAt).toBeInstanceOf(Date);
		expect(String(row?.removedBy)).toBe(owner.id);
		// Gone now: a second removal finds nothing.
		await expectError(await remove(owner, picture.id), 404, CODES.notFound);
	});

	test("another player: 403, the picture stays", async () => {
		const { key, picture } = await ownerWithPicture();
		const stranger = await makeUser();
		await expectError(await remove(stranger, picture.id), 403, CODES.forbidden);
		expect(objects.has(key)).toBe(true);
		const row = await db.MediaUploadModel.findOne({ key }).lean();
		expect(row?.removedAt).toBeUndefined();
	});

	test("staff (mod): 200, and the removal is in the staff log", async () => {
		const { key, owner, picture } = await ownerWithPicture();
		const mod = await makeUser("mod");
		const res = await remove(mod, picture.id);
		expect(res.status).toBe(200);
		expect(objects.has(key)).toBe(false);
		const log = await db.ServerLogModel.findOne({ actorId: mod.id }).lean();
		expect(log?.message).toContain(key);
		expect(log?.message).toContain(owner.id);
	});

	test("staff removing their own picture is not logged as staff work", async () => {
		const mod = await makeUser("mod");
		const picture = await uploaded(mod, png(16, 16));
		expect((await remove(mod, picture.id)).status).toBe(200);
		expect(await db.ServerLogModel.countDocuments({ actorId: mod.id })).toBe(0);
	});

	test("signed out: 401; banned: 403; cross-site: 403 CSRF", async () => {
		const { key, owner, picture } = await ownerWithPicture();
		await expectError(await remove(null, picture.id), 401, "UNAUTHORIZED");
		await expectError(
			await call("DELETE", `/${picture.id}`, owner, { origin: false }),
			403,
			"CSRF"
		);
		await ban(owner);
		await expectError(await remove(owner, picture.id), 403, "FORBIDDEN");
		expect(objects.has(key)).toBe(true);
	});
});

describe("what is refused", () => {
	test("not an id: 400; an unknown id: 404", async () => {
		const user = await makeUser();
		await expectError(await remove(user, "nope"), 400, "VALIDATION_ERROR");
		await expectError(await remove(user, "a".repeat(32)), 404, CODES.notFound);
	});

	test("the removal rate limit: 429 RATE_LIMITED", async () => {
		const { key, owner, picture } = await ownerWithPicture();
		await exhaustLimit("remove", owner);
		await expectError(await remove(owner, picture.id), 429, "RATE_LIMITED");
		expect(objects.has(key)).toBe(true);
	});
});
