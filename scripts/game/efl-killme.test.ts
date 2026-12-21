// A tf_halloween_pickup spawned over a pit or inside solid is removed inside DispatchSpawn ("Item
// tf_halloween_pickup fell out of level"), which marks it with EFL_KILLME. Overwriting m_iEFlags
// afterwards clears that mark, a second remove (the round-end sweep) queues it again, and the engine
// deletes it twice: SIGSEGV in CGlobalEntityList::CleanupDeleteList (HK x1000, titantf/titan#1147).
// Static checks of titan's own plugin sources. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting"
);
const EFLAGS_WRITE = /SetEntProp\([^,]+,\s*Prop_Data,\s*"m_iEFlags",/u;
const KEEPS_KILLME = /GetEntProp\([^)]*"m_iEFlags"\)|killme/iu;
const KILLME_CHECK = /Floor_Doomed\(|"m_iEFlags"\)\s*&\s*\(1 << 0\)/u;
const SP = /\.(sp|inc)$/u;
const LAUNCH_INDENTED = /^\t\tFloor_Launch\(/mu;
const SWEEP_SKIPS_DOOMED =
	/Titan_IsValidEnt\(entity\) && !Floor_Doomed\(entity\)\)\n\t\t\{\n\t\t\tRemoveEntity\(entity\);/u;
const AFTER_SPAWN = /DispatchSpawn\(entity\);\n(.*)\n/gu;
const DOOMED_CHECK = /Floor_Doomed\(entity\)/u;
const CRUMPKIN_STOPS =
	/"tf_halloween_pickup"[\s\S]*DispatchSpawn\(entity\);[\s\S]{0,400}"m_iEFlags"\) & \(1 << 0\)\)\n\t\t\{\n\t\t\tcontinue;/u;

const read = (path: string) =>
	readFileSync(path, "utf8").replaceAll("\r\n", "\n");

function titanSources(dir: string): string[] {
	const out: string[] = [];
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			out.push(...titanSources(path));
		} else if (SP.test(name)) {
			out.push(path);
		}
	}
	return out;
}

describe("EFL_KILLME survives titan's m_iEFlags writes (#1147)", () => {
	const files = readdirSync(SCRIPTING)
		.filter((name) => name.startsWith("titan"))
		.flatMap((name) => {
			const path = join(SCRIPTING, name);
			return statSync(path).isDirectory() ? titanSources(path) : [path];
		})
		.filter((path) => SP.test(path));

	test("every overwrite keeps EFL_KILLME or runs only after a KILLME check", () => {
		const bad: string[] = [];
		for (const file of files) {
			const lines = read(file).split("\n");
			lines.forEach((line, i) => {
				if (!EFLAGS_WRITE.test(line) || KEEPS_KILLME.test(line)) {
					return;
				}
				const before = lines.slice(Math.max(0, i - 12), i).join("\n");
				if (!KILLME_CHECK.test(before)) {
					bad.push(`${file.slice(SCRIPTING.length + 1)}:${i + 1}`);
				}
			});
		}
		expect(bad).toEqual([]);
	});

	test("floor loot skips pickups that fell out of the level, and the round-end sweep skips them too", () => {
		const floor = read(join(SCRIPTING, "titan-supply", "floor.sp"));
		expect(floor).toContain("static bool Floor_Launch(");
		expect(floor).not.toMatch(LAUNCH_INDENTED);
		expect(floor).toMatch(SWEEP_SKIPS_DOOMED);
		for (const spawn of floor.matchAll(AFTER_SPAWN)) {
			expect(spawn[1]).toMatch(DOOMED_CHECK);
		}
	});

	test("Halloween crumpkins stop when the spawn already removed them", () => {
		const halloween = read(join(SCRIPTING, "titan-seasonal", "halloween.sp"));
		expect(halloween).toMatch(CRUMPKIN_STOPS);
	});
});
