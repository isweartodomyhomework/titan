// bun test apps/server/src/services/content/weare-pack.test.ts
// The We Are Titan pack helpers and the hashing download (against a local
// HTTP server). No database.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { serve } from "bun";

import { downloadHash, mapPool } from "./download-hash";
import { publishPackInput } from "./manifest";
import {
	fillUrlTemplate,
	parseArchiveManifest,
	parseHashCache,
	sortPictures,
	uniquePictures,
	WEARE_PACK,
	type WearePicture,
	weareOriginalUrl,
	wearePackFiles,
	wearePackInput,
	wearePackPath,
} from "./weare-pack";

const SHA = "a".repeat(64);
const picture = (
	key: string,
	takenAt: string | null,
	ext = "png"
): WearePicture => ({
	ext,
	key,
	name: `${key} shot.${ext}`,
	size: 10,
	takenAt: takenAt ? new Date(takenAt) : null,
});

describe("We Are Titan pack", () => {
	test("paths by UTC date taken, Undated without one", () => {
		expect(wearePackPath(picture("974b6a3d1964", "2022-05-16T04:08:00Z"))).toBe(
			"2022/2022-05-16 974b6a3d1964.png"
		);
		// 23:30 in UTC-5 is the next day in UTC.
		expect(
			wearePackPath(
				picture("0123456789ab", "2019-12-31T23:30:00-05:00", "JPEG")
			)
		).toBe("2020/2020-01-01 0123456789ab.jpeg");
		expect(wearePackPath(picture("0123456789ab", null))).toBe(
			"Undated/0123456789ab.png"
		);
		expect(() => wearePackPath(picture("../etc", null))).toThrow();
		expect(() => wearePackPath(picture("0123456789ab", null, "exe"))).toThrow();
	});

	test("file URL is the original on media.titan.tf", () => {
		expect(weareOriginalUrl({ ext: "png", key: "974b6a3d1964" })).toBe(
			"https://media.titan.tf/gallery/weare/orig/974b6a3d1964.png"
		);
		expect(
			fillUrlTemplate(
				"https://mirror.example.com/i/{name}?k={key}.{ext}",
				picture("974b6a3d1964", null)
			)
		).toBe(
			"https://mirror.example.com/i/974b6a3d1964%20shot.png?k=974b6a3d1964.png"
		);
	});

	test("files: only hashed pictures, valid for the publish route", () => {
		const pictures = sortPictures([
			picture("bbbbbbbbbbbb", null),
			picture("aaaaaaaaaaaa", "2021-03-04T00:00:00Z"),
			picture("cccccccccccc", "2016-01-01T00:00:00Z", "gif"),
		]);
		expect(pictures.map((p) => p.key)).toEqual([
			"cccccccccccc",
			"aaaaaaaaaaaa",
			"bbbbbbbbbbbb",
		]);
		const files = wearePackFiles(pictures, {
			aaaaaaaaaaaa: { sha256: SHA, size: 7 },
			bbbbbbbbbbbb: { sha256: SHA, size: 8 },
		});
		expect(files.map((f) => [f.path, f.size])).toEqual([
			["2021/2021-03-04 aaaaaaaaaaaa.png", 7],
			["Undated/bbbbbbbbbbbb.png", 8],
		]);
		const input = publishPackInput.parse(wearePackInput(files));
		expect(input).toMatchObject({
			key: "weare-titan",
			name: "We Are Titan",
			target: "pictures",
		});
		expect(input.description).toBe(WEARE_PACK.description);
	});

	test("repeated keys are dropped; a clashing path throws", () => {
		const a = picture("aaaaaaaaaaaa", null);
		expect(uniquePictures([a, { ...a, name: "again" }])).toEqual([a]);
		expect(() =>
			wearePackFiles([a, a], { aaaaaaaaaaaa: { sha256: SHA, size: 1 } })
		).toThrow("aaaaaaaaaaaa");
	});

	test("hash cache keeps only valid entries", () => {
		expect(
			parseHashCache(
				JSON.stringify({
					aaaaaaaaaaaa: { sha256: SHA, size: 3 },
					bad: { sha256: SHA, size: 3 },
					bbbbbbbbbbbb: { sha256: "x", size: 3 },
				})
			)
		).toEqual({ aaaaaaaaaaaa: { sha256: SHA, size: 3 } });
		expect(parseHashCache("not json")).toEqual({});
		expect(parseHashCache("[]")).toEqual({});
	});

	test("archive manifest rows (gallery/weare/manifest.json)", () => {
		const rows = parseArchiveManifest({
			images: [
				{
					color: "#c46333",
					ext: "png",
					key: "974b6a3d1964",
					md5: "974b6a3d19643f8f31c794ada1957dd0",
					name: "HellishTitans000000.png",
					size: 819_789,
					takenAt: "2022-05-16T04:08:00.000Z",
				},
			],
			set: "weare",
			version: 1,
		});
		expect(rows).toEqual([
			{
				ext: "png",
				key: "974b6a3d1964",
				name: "HellishTitans000000.png",
				size: 819_789,
				takenAt: new Date("2022-05-16T04:08:00.000Z"),
			},
		]);
		expect(() =>
			parseArchiveManifest({ images: [], set: "history" })
		).toThrow();
		expect(() =>
			parseArchiveManifest({ images: [{ ext: "png", key: "x", name: "n" }] })
		).toThrow();
	});
});

describe("downloadHash", () => {
	const body = new TextEncoder().encode("hello titan");
	let server: ReturnType<typeof serve>;
	let flaky = 0;
	beforeAll(() => {
		server = serve({
			fetch(request) {
				const { pathname } = new URL(request.url);
				flaky += pathname === "/flaky" ? 1 : 0;
				if (pathname === "/flaky" && flaky <= 2) {
					return new Response("busy", { status: 503 });
				}
				if (pathname === "/missing") {
					flaky += 100;
					return new Response("no", { status: 404 });
				}
				return new Response(body);
			},
			port: 0,
		});
	});
	afterAll(() => server.stop(true));

	test("hashes the streamed bytes and retries 5xx", async () => {
		const hash = await downloadHash(`${server.url}flaky`, { backoffMs: 1 });
		expect(hash).toEqual({
			md5: createHash("md5").update(body).digest("hex"),
			sha256: createHash("sha256").update(body).digest("hex"),
			size: body.byteLength,
		});
		expect(flaky).toBe(3);
	});

	test("a 404 fails at once", async () => {
		const before = flaky;
		await expect(
			downloadHash(`${server.url}missing`, { backoffMs: 1 })
		).rejects.toThrow("HTTP 404");
		expect(flaky - before).toBe(100);
	});

	test("mapPool bounds concurrency and keeps per-item errors", async () => {
		let running = 0;
		let peak = 0;
		const results = await mapPool([1, 2, 3, 4, 5], 2, async (n) => {
			running += 1;
			peak = Math.max(peak, running);
			await sleep(5);
			running -= 1;
			if (n === 3) {
				throw new Error("three");
			}
			return n * 2;
		});
		expect(peak).toBe(2);
		expect(results.map((r) => r.status)).toEqual([
			"fulfilled",
			"fulfilled",
			"rejected",
			"fulfilled",
			"fulfilled",
		]);
	});
});
