import { describe, expect, test } from "bun:test";

import {
	isStaleBuildError,
	reloadForNewBuild,
	STALE_RELOAD_GAP_MS,
	STALE_RELOAD_KEY,
} from "./stale-build";

const chunkError = () => {
	const error = new Error(
		"Failed to load chunk /_next/static/chunks/abc123.js from module 64526"
	);
	error.name = "ChunkLoadError";
	return error;
};

const memory = () => {
	const map = new Map<string, string>();
	return {
		getItem: (key: string) => map.get(key) ?? null,
		map,
		setItem: (key: string, value: string) => {
			map.set(key, value);
		},
	};
};

describe("isStaleBuildError", () => {
	test("knows the old-build errors of Next.js and the browsers", () => {
		expect(isStaleBuildError(chunkError())).toBe(true);
		expect(isStaleBuildError(new Error("Loading chunk 123 failed."))).toBe(
			true
		);
		expect(isStaleBuildError(new Error("Loading CSS chunk app failed"))).toBe(
			true
		);
		expect(
			isStaleBuildError(
				new TypeError("Failed to fetch dynamically imported module: /x.js")
			)
		).toBe(true);
		expect(
			isStaleBuildError(new TypeError("Importing a module script failed."))
		).toBe(true);
	});

	test("leaves every other error to the error screen", () => {
		expect(
			isStaleBuildError(new Error("Cannot read properties of undefined"))
		).toBe(false);
		expect(isStaleBuildError("ChunkLoadError")).toBe(false);
		expect(isStaleBuildError(null)).toBe(false);
	});
});

describe("reloadForNewBuild", () => {
	test("reloads once for an old build, then not again within a minute", () => {
		const storage = memory();
		let reloads = 0;
		const reload = () => {
			reloads += 1;
		};
		const now = 1_000_000;
		expect(reloadForNewBuild(chunkError(), { now, reload, storage })).toBe(
			true
		);
		expect(storage.map.get(STALE_RELOAD_KEY)).toBe(String(now));
		expect(
			reloadForNewBuild(chunkError(), { now: now + 5000, reload, storage })
		).toBe(false);
		expect(reloads).toBe(1);
		expect(
			reloadForNewBuild(chunkError(), {
				now: now + STALE_RELOAD_GAP_MS,
				reload,
				storage,
			})
		).toBe(true);
		expect(reloads).toBe(2);
	});

	test("never reloads for other errors, or without storage", () => {
		let reloads = 0;
		const reload = () => {
			reloads += 1;
		};
		expect(
			reloadForNewBuild(new Error("boom"), { reload, storage: memory() })
		).toBe(false);
		const broken = {
			getItem: () => {
				throw new Error("denied");
			},
			setItem: () => undefined,
		};
		expect(reloadForNewBuild(chunkError(), { reload, storage: broken })).toBe(
			false
		);
		expect(reloads).toBe(0);
	});
});
