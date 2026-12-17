// Edict watchdog (#730): source pins. The engine reuses a freed edict only
// about a second later, so at 32 slots on x1000 the recently freed ones can
// fill the 2,048 limit and crash the server ("ED_Alloc: no free edicts").
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

describe("edict watchdog", () => {
	test("titan-server loads the watchdog and feeds it destroyed entities", () => {
		const server = read("titan-server.sp");
		expect(server).toContain('#include "titan-server/edicts.sp"');
		expect(server).toContain("Edicts_Init();");
		expect(server).toContain("Edicts_OnEntityDestroyed(entity);");
	});

	test("the watchdog publishes the locked count and keeps Edict Limiter's block above it", () => {
		const edicts = read("titan-server/edicts.sp");
		expect(edicts).toContain('"titan_edicts_locked"');
		expect(edicts).toContain('"ed_lowedict_block_threshold"');
	});

	test("Titan_EntityRoom counts recently freed edicts as used", () => {
		const entity = read("include/titan/common/entity.inc");
		expect(entity).toContain('FindConVar("titan_edicts_locked")');
		expect(entity).toContain(
			"GetMaxEntities() - Titan_GetEntityCount() - Titan_LockedEdicts() > reserve"
		);
	});
});
