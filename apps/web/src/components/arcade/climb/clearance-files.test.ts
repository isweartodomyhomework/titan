import { describe, expect, test } from "bun:test";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import {
	CLEARANCE_DIR,
	CLIMB_MAPS,
	clearanceProblems,
} from "../../../../scripts/climb/check-clearance";

describe("the Climb's map grids (#796)", () => {
	test("every map the tower stands in ships with the site", () => {
		expect(CLIMB_MAPS.length).toBeGreaterThan(0);
		expect(clearanceProblems()).toEqual([]);
	});

	test("the build check names a missing or broken grid", () => {
		const dir = mkdtempSync(join(tmpdir(), "climb-grids-"));
		try {
			const [first, second, ...rest] = CLIMB_MAPS as [string, string];
			copyFileSync(
				join(CLEARANCE_DIR, `${first}.bin`),
				join(dir, `${first}.bin`)
			);
			writeFileSync(join(dir, `${second}.bin`), gzipSync(new Uint8Array(64)));
			const problems = clearanceProblems(dir);
			expect(problems).toHaveLength(1 + rest.length);
			expect(problems[0]).toStartWith(`${second}: Not a Climb clearance grid`);
			for (const [at, map] of rest.entries()) {
				expect(problems[at + 1]).toStartWith(`${map}: `);
				expect(problems[at + 1]).toEndWith("is missing");
			}
		} finally {
			rmSync(dir, { force: true, recursive: true });
		}
	});
});
