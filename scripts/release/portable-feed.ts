/**
 * The update feed of the portable Windows build (#961), written by
 * `desktop-assets.ts manifest` beside latest.json and published as
 * `launcher/latest-portable.json`. A portable launcher replaces its own exe
 * with the one in the zip, so it reads this feed instead of latest.json: the
 * Tauri updater there would run an installer.
 *
 * Shape: `{ version, notes, pub_date, url, signature }`, where signature is
 * the zip's minisign `.sig` (the key of the installer updates) and url points
 * at the zip as latest.json's entries point at the installers.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PORTABLE_ZIP, releaseUrls } from "./launcher-feed";

/** The feed file, in the release folder and on the downloads origin. */
export const PORTABLE_FEED = "latest-portable.json";

export interface PortableFeed {
	notes: string;
	pub_date: string;
	signature: string;
	url: string;
	version: string;
}

export function buildPortableFeed(input: {
	baseUrl?: string;
	notes: string;
	now: Date;
	repo: string;
	signature: string;
	tag: string;
	version: string;
}): PortableFeed {
	if (!input.signature) {
		throw new Error(`empty signature for ${PORTABLE_ZIP}`);
	}
	return {
		version: input.version,
		notes: input.notes,
		pub_date: input.now.toISOString(),
		url: releaseUrls(input)(PORTABLE_ZIP),
		signature: input.signature,
	};
}

/**
 * Writes the feed into `release` when the portable zip is there and adds it
 * to `names`. The zip must be signed: an unsigned one would be offered to
 * launchers that refuse it.
 */
export function writePortableFeed(
	release: string,
	names: Set<string>,
	input: {
		baseUrl?: string;
		notes: string;
		now: Date;
		repo: string;
		tag: string;
		version: string;
	}
): void {
	if (!names.has(PORTABLE_ZIP)) {
		return;
	}
	if (!names.has(`${PORTABLE_ZIP}.sig`)) {
		throw new Error(`no ${PORTABLE_ZIP}.sig beside the portable zip`);
	}
	const signature = readFileSync(
		join(release, `${PORTABLE_ZIP}.sig`),
		"utf8"
	).trim();
	const feed = buildPortableFeed({ ...input, signature });
	writeFileSync(
		join(release, PORTABLE_FEED),
		`${JSON.stringify(feed, null, 2)}\n`
	);
	names.add(PORTABLE_FEED);
}
