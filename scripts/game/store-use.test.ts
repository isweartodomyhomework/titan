// The inventory "Use" button (#922): titan-items fires TitanItems_OnItemUse
// and only a plugin that answers it can use the item. For a long time no
// plugin did, so chests, supply fragments, gift cards and EXP packs could not
// be used in game at all. These pins keep titan-store answering it for every
// item function the server's `store.use` accepts. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { FRAGMENT_ROLLS } from "../../packages/game-contract/src";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
/** The forward signature of include/titan/items.inc. */
const USE_HOOK =
	/public Action TitanItems_OnItemUse\(int client, const char\[\] inventoryId, const char\[\] itemRef, const char\[\] type, const char\[\] itemFunction\)/u;
/** The fragment line of Use_KindOf, then `{ return Use_Fragment;`. */
const RETURNS_FRAGMENT = /^[^\n]*\n\s*\{\n\s*return Use_Fragment;/u;

const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

/** Every plugin source (top level and module folders), comments kept. */
function allSources(): string {
	const out: string[] = [];
	for (const entry of readdirSync(SCRIPTING, { withFileTypes: true })) {
		if (entry.isFile() && entry.name.endsWith(".sp")) {
			out.push(read(entry.name));
		} else if (
			entry.isDirectory() &&
			entry.name !== "include" &&
			entry.name !== "tests"
		) {
			for (const f of readdirSync(join(SCRIPTING, entry.name))) {
				if (f.endsWith(".sp")) {
					out.push(read(join(entry.name, f)));
				}
			}
		}
	}
	return out.join("\n");
}

/** The body of a SourcePawn function (from its signature to the closing brace). */
function body(source: string, signature: string): string {
	const at = source.indexOf(signature);
	expect(at).toBeGreaterThan(-1);
	const end = source.indexOf("\n}\n", at);
	return source.slice(at, end);
}

describe("inventory Use button (#922)", () => {
	test("some plugin answers TitanItems_OnItemUse", () => {
		expect(allSources()).toMatch(USE_HOOK);
	});

	test("titan-store answers it and starts store.use for items it knows", () => {
		const plugin = read("titan-store.sp");
		expect(plugin).toContain(
			"#undef REQUIRE_PLUGIN\n#include <titan/items>\n#define REQUIRE_PLUGIN"
		);
		const hook = body(
			read("titan-store/use.sp"),
			"public Action TitanItems_OnItemUse("
		);
		expect(hook).toContain("Use_KindOf(itemFunction) == Use_None");
		expect(hook).toContain("return Plugin_Continue;");
		expect(hook).toContain(
			"Use_Start(client, inventoryId, itemFunction, name, quality);"
		);
		expect(hook).toContain("return Plugin_Handled;");
	});

	test("every supply fragment function the server rolls is a fragment in the plugin", () => {
		const kindOf = body(read("titan-store/use.sp"), "UseKind Use_KindOf(");
		const fragmentLine = kindOf
			.split("\n")
			.find((l) => l.includes("Chest_SupplyDrop_Fragment"));
		expect(fragmentLine).toBeDefined();
		for (const fn of Object.keys(FRAGMENT_ROLLS)) {
			expect(fragmentLine).toContain(`StrEqual(fn, "${fn}")`);
		}
		const after = kindOf.slice(kindOf.indexOf(fragmentLine ?? ""));
		expect(after).toMatch(RETURNS_FRAGMENT);
	});

	test("the plugin's chest rule never takes a fragment", () => {
		const kindOf = body(read("titan-store/use.sp"), "UseKind Use_KindOf(");
		expect(kindOf).toContain('StrContains(fn, "_Fragment") == -1');
	});
});
