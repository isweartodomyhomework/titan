// The portable Windows zip (#961): its sidecar and latest-portable.json,
// written by `desktop-assets.ts manifest` beside latest.json.
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isInstaller, PORTABLE_ZIP } from "../release/launcher-feed";
import { buildPortableFeed, PORTABLE_FEED } from "../release/portable-feed";
import {
	claimScratch,
	fileOf,
	hex,
	latestOf,
	manifestOf,
	stageAll,
} from "./desktop-release-fixtures";

claimScratch();

const WINDOWS = {
	"Titan.Launcher_0.1.0_x64-setup.exe": "nsis",
	"Titan.Launcher_0.1.0_x64-setup.exe.sig": "sig-nsis",
};

const releaseFile = (dir: string, name: string) =>
	readFileSync(join(dir, "release", name), "utf8");

test("a signed portable zip gets latest-portable.json and a sidecar", () => {
	const dir = stageAll("portable-signed", {
		"windows-x86_64": {
			...WINDOWS,
			[PORTABLE_ZIP]: "zip",
			[`${PORTABLE_ZIP}.sig`]: "sig-zip\n",
		},
	});
	const names = manifestOf(dir, { baseUrl: "https://downloads.titan.tf" });
	const text = releaseFile(dir, PORTABLE_FEED);
	// The rust lane's reader takes exactly these keys.
	expect(Object.keys(JSON.parse(text))).toEqual([
		"version",
		"notes",
		"pub_date",
		"url",
		"signature",
	]);
	expect(JSON.parse(text)).toEqual({
		version: "0.1.0",
		notes: "n",
		pub_date: "2026-10-25T00:00:00.000Z",
		url: "https://downloads.titan.tf/launcher/releases/0.1.0/titan-launcher-portable-x64.zip",
		signature: "sig-zip",
	});
	expect(names).toContain(PORTABLE_FEED);
	expect(names).toContain(`${PORTABLE_ZIP}.sha256`);
	expect(releaseFile(dir, `${PORTABLE_ZIP}.sha256`)).toBe(
		`${hex("zip")}  ${PORTABLE_ZIP}\n`
	);
	const sums = releaseFile(dir, "SHA256SUMS");
	expect(sums).toContain(`${hex("zip")}  ${PORTABLE_ZIP}\n`);
	expect(sums).toContain(`${hex(text)}  ${PORTABLE_FEED}\n`);
	// latest.json lists the zip only under its own key, for the website;
	// the installers' keys never point at it.
	const platforms = latestOf(dir).platforms;
	expect(fileOf(platforms["windows-x86_64-portable"]?.url ?? "")).toBe(
		PORTABLE_ZIP
	);
	expect(
		Object.entries(platforms)
			.filter(([key]) => key !== "windows-x86_64-portable")
			.map(([, entry]) => fileOf(entry.url))
	).not.toContain(PORTABLE_ZIP);
});

test("an unsigned portable zip fails the manifest", () => {
	const dir = stageAll("portable-unsigned", {
		"windows-x86_64": { ...WINDOWS, [PORTABLE_ZIP]: "zip" },
	});
	expect(() => manifestOf(dir)).toThrow(
		`no ${PORTABLE_ZIP}.sig beside the portable zip`
	);
});

test("a release without the portable zip has no portable feed", () => {
	const dir = stageAll("portable-none", { "windows-x86_64": WINDOWS });
	expect(manifestOf(dir)).not.toContain(PORTABLE_FEED);
	expect(existsSync(join(dir, "release", PORTABLE_FEED))).toBe(false);
});

test("a staged latest-portable.json clashes with the generated one", () => {
	const dir = stageAll("portable-clash", {
		"windows-x86_64": { ...WINDOWS, [PORTABLE_FEED]: "{}" },
	});
	expect(() => manifestOf(dir)).toThrow("clashes with a generated file");
});

test("the portable feed points at the GitHub release without a base url", () => {
	const input = {
		notes: "n",
		now: new Date("2026-10-25T00:00:00Z"),
		repo: "titantf/hype",
		tag: "desktop-v0.1.0",
		version: "0.1.0",
	};
	expect(buildPortableFeed({ ...input, signature: "s" }).url).toBe(
		"https://github.com/titantf/hype/releases/download/desktop-v0.1.0/titan-launcher-portable-x64.zip"
	);
	expect(() => buildPortableFeed({ ...input, signature: "" })).toThrow(
		"empty signature"
	);
});

test("the portable zip gets a sidecar, other zips do not", () => {
	expect([PORTABLE_ZIP, "other.zip"].map(isInstaller)).toEqual([true, false]);
});
