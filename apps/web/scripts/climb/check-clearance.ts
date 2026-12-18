#!/usr/bin/env bun
// Build check: every map the Climb stands in (engine.ts ZONES) has its
// clearance grid in public/arcade/climb/clearance, and the grid reads. The
// grids are written by voxelize-maps.ts from the converted maps and are kept
// in git, so every image the Dockerfile builds serves them; without them the
// tower can't be climbed at all (#796). The web build (package.json "build")
// runs this first and stops when a grid is missing or broken.
//
//   bun scripts/climb/check-clearance.ts

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { ZONES } from "@hype/contracts/climb-engine";
import { parseClearance } from "../../src/components/arcade/climb/clearance";

export const CLEARANCE_DIR = join(
	import.meta.dirname,
	"../../public/arcade/climb/clearance"
);

/** The maps the Climb needs a grid for, once each. */
export const CLIMB_MAPS: readonly string[] = [
	...new Set(ZONES.map((zone) => zone.map)),
];

/** What is wrong with the grids in `dir`, one line a map; empty when every
 * map has a grid that reads and holds some of the map. */
export function clearanceProblems(dir = CLEARANCE_DIR): string[] {
	const problems: string[] = [];
	for (const map of CLIMB_MAPS) {
		const path = join(dir, `${map}.bin`);
		if (!existsSync(path)) {
			problems.push(`${map}: ${path} is missing`);
			continue;
		}
		try {
			const grid = parseClearance(
				new Uint8Array(gunzipSync(readFileSync(path)))
			);
			if (!grid.tops.some((top) => top >= 0)) {
				problems.push(`${map}: the grid holds none of the map`);
			}
		} catch (error) {
			problems.push(
				`${map}: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}
	return problems;
}

if (import.meta.main) {
	const problems = clearanceProblems();
	if (problems.length > 0) {
		console.error(
			[
				"The Climb's map grids are missing or broken, so the tower could not be climbed on this build:",
				...problems.map((problem) => `  ${problem}`),
				"Write them again with: bun apps/web/scripts/climb/voxelize-maps.ts <assets dir with maps/>",
			].join("\n")
		);
		process.exitCode = 1;
	} else {
		console.log(
			`Climb map grids: ${CLIMB_MAPS.length} of ${CLIMB_MAPS.length}`
		);
	}
}
