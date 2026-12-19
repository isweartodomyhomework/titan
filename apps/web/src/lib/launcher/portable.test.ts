/// <reference types="bun" />
// The portable Windows zip (#961) in the promo: listed only under its
// `windows-<arch>-portable` feed key, next to the installer, never instead.

import { describe, expect, test } from "bun:test";

import { parseLauncherFeed } from "./feed";
import { APPIMAGE, FILES, feed, ORIGIN, SIG, WINDOWS } from "./feed-fixtures";
import {
	buildKindOf,
	buildLabel,
	type LauncherBuild,
	otherBuilds,
	pickBuild,
} from "./platforms";

const ZIP_URL = `${FILES}/titan-launcher-portable-x64.zip`;
const PORTABLE = { signature: SIG, url: ZIP_URL };

/** The builds a feed keeps, or the reason it fails. */
const buildsOf = (platforms: Record<string, unknown>) => {
	const result = parseLauncherFeed(feed(platforms), ORIGIN);
	return result.ok ? result.release.builds : result.reason;
};

describe("portable zip", () => {
	test("its key makes the zip a Windows portable build", () => {
		expect(
			buildsOf({
				"windows-x86_64-nsis": WINDOWS,
				"windows-x86_64-portable": PORTABLE,
			})
		).toEqual([
			{
				arch: "x86_64",
				kind: "exe",
				os: "windows",
				sha256: WINDOWS.sha256,
				size: WINDOWS.size,
				url: WINDOWS.url,
			},
			{
				arch: "x86_64",
				kind: "portable",
				os: "windows",
				sha256: null,
				size: null,
				url: ZIP_URL,
			},
		]);
	});

	test("a zip under any other key, or on another system, is dropped", () => {
		expect(
			buildsOf({
				"linux-x86_64": APPIMAGE,
				"linux-x86_64-portable": PORTABLE,
				"windows-x86_64": PORTABLE,
				"windows-x86_64-nsis": PORTABLE,
				"windows-x86_64-portable": { ...WINDOWS, url: `${ZIP_URL}.sig` },
			})
		).toEqual([
			{
				arch: "x86_64",
				kind: "appimage",
				os: "linux",
				sha256: APPIMAGE.sha256,
				size: APPIMAGE.size,
				url: APPIMAGE.url,
			},
		]);
	});

	test("outside the release folder it is dropped like an installer", () => {
		expect(
			buildsOf({
				"windows-x86_64-portable": {
					...PORTABLE,
					url: `${ORIGIN}/launcher/titan-launcher-portable-x64.zip`,
				},
			})
		).toBe("empty");
	});

	test("buildKindOf: the bundle decides, then the extension", () => {
		expect(buildKindOf("windows", "portable", "/a/x.zip")).toBe("portable");
		expect(buildKindOf("windows", "portable", "/a/X.ZIP")).toBe("portable");
		expect(buildKindOf("windows", "portable", "/a/x.exe")).toBeNull();
		expect(buildKindOf("linux", "portable", "/a/x.zip")).toBeNull();
		expect(buildKindOf("windows", "nsis", "/a/x.zip")).toBeNull();
		expect(buildKindOf("windows", undefined, "/a/x.zip")).toBeNull();
		expect(buildKindOf("windows", "nsis", "/a/x-setup.exe")).toBe("exe");
	});

	test("labelled, offered after the installers, never picked first", () => {
		const build = (kind: LauncherBuild["kind"]): LauncherBuild => ({
			arch: "x86_64",
			kind,
			os: "windows",
			sha256: "0".repeat(64),
			size: null,
			url: `${FILES}/${kind}`,
		});
		const zip = build("portable");
		const exe = build("exe");
		const msi = build("msi");
		expect(buildLabel(zip)).toBe("Windows portable (.zip)");
		const visitor = { arm: false, os: "windows" } as const;
		expect(pickBuild([zip, msi, exe], visitor)).toBe(exe);
		expect(pickBuild([zip], visitor)).toBe(zip);
		expect(otherBuilds([zip, msi, exe], exe)).toEqual([msi, zip]);
	});
});
