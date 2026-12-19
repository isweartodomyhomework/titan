import { describe, expect, test } from "bun:test";

import { parseStableManifest } from "./stable-build";

const COMMIT = "9cf210e5284ef82a24b1b3037bb21272ded7348d";

describe("parseStableManifest (#952)", () => {
	test("reads the build of a plugins-stable manifest", () => {
		expect(
			parseStableManifest({
				commit: COMMIT,
				files: [],
				repo: "titantf/titan",
				schema: 1,
				tag: "plugins-v3.1.0.82",
				version: "3.1.0.82",
			})
		).toEqual({
			build: 82,
			commit: COMMIT,
			major: 3,
			minor: 1,
			revision: 0,
			tag: "plugins-v3.1.0.82",
			version: "3.1.0.82",
		});
	});

	test("anything else names no build", () => {
		const good = {
			commit: COMMIT,
			repo: "titantf/titan",
			tag: "plugins-v3.1.0.82",
			version: "3.1.0.82",
		};
		for (const body of [
			null,
			"3.1.0.82",
			{ ...good, repo: "someone/else" },
			{ ...good, version: "3.1.0-dev" },
			{ ...good, version: "3.1.0" },
			{ ...good, commit: "9cf210e5" },
			{ ...good, tag: "v3.1.0.82; rm -rf" },
			{ ...good, version: 82 },
		]) {
			expect(parseStableManifest(body)).toBeNull();
		}
	});
});
