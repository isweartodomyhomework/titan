// IndexNow (lib/indexnow.ts): the key file the engines read back, and the
// submissions the ping script sends.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	INDEXNOW_BATCH,
	INDEXNOW_HOST,
	INDEXNOW_KEY,
	INDEXNOW_KEY_LOCATION,
	indexNowBodies,
} from "./indexnow";

const HEX32 = /^[0-9a-f]{32}$/;

describe("IndexNow", () => {
	test("the key is 32 hex digits, served as /<key>.txt", () => {
		expect(INDEXNOW_KEY).toMatch(HEX32);
		const file = join(import.meta.dir, "../../public", `${INDEXNOW_KEY}.txt`);
		expect(readFileSync(file, "utf8")).toBe(INDEXNOW_KEY);
		expect(INDEXNOW_KEY_LOCATION).toBe(`https://titan.tf/${INDEXNOW_KEY}.txt`);
	});

	test("sends titan.tf URLs once each, 10,000 a submission", () => {
		const urls = Array.from(
			{ length: INDEXNOW_BATCH + 5 },
			(_, k) => `https://titan.tf/u/7656119800${String(k).padStart(7, "0")}`
		);
		const bodies = indexNowBodies([
			...urls,
			urls[0] ?? "",
			"https://example.com/forum",
			"not a url",
		]);
		expect(bodies.map((b) => b.urlList.length)).toEqual([INDEXNOW_BATCH, 5]);
		for (const body of bodies) {
			expect(body.host).toBe(INDEXNOW_HOST);
			expect(body.key).toBe(INDEXNOW_KEY);
			expect(body.keyLocation).toBe(INDEXNOW_KEY_LOCATION);
		}
		expect(bodies.flatMap((b) => b.urlList)).toEqual(urls);
		expect(indexNowBodies([])).toEqual([]);
	});
});
