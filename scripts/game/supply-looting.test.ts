// Hold-[RELOAD] looting (titan-supply/looting.sp, #1098): fragments, item drops,
// supply chests, faucets and oddities share one timer, Timer_Looting. It only
// counts down while it is the player's g_hLootTimer, so every timer it starts
// must be stored there, or no loot ever finishes. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const LOOTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting/titan-supply/looting.sp"
);
const looting = readFileSync(LOOTING, "utf8").replaceAll("\r\n", "\n");

const STARTS = /^[^\n]*CreateTimer\([^;]*Timer_Looting[^;]*;/gm;
const STORED = /^\s*g_hLootTimer\[client\] = CreateTimer\(/;
const GUARD = /timer != g_hLootTimer\[client\]/;

const KINDS = [
	{
		collect: "Fragments_Collect",
		kind: "LOOT_FRAGMENT",
		name: "FloorLoot_SupplyDrop_Fragment",
	},
	{
		collect: "ItemDrop_Collect",
		kind: "LOOT_ITEMDROP",
		name: "FloorLoot_ItemDrop",
	},
	{
		collect: "SupplyChest_Collect",
		kind: "LOOT_SUPPLYCHEST",
		name: "RareSpawn_SupplyChest",
	},
	{
		collect: "Faucet_Collect",
		kind: "LOOT_FAUCET",
		name: "RareSpawn_SupplyFaucet",
	},
	{ collect: "Oddity_Collect", kind: "LOOT_ODDITY", name: "Oddity_" },
];

const body = (name: string) => {
	const start = looting.indexOf(`public Action ${name}(`);
	expect(start).toBeGreaterThan(-1);
	return looting.slice(start, looting.indexOf("\n}\n", start));
};

describe("hold-[RELOAD] looting", () => {
	test("every loot timer is the player's g_hLootTimer", () => {
		const starts = looting.match(STARTS) ?? [];
		expect(starts.length).toBeGreaterThan(0);
		for (const line of starts) {
			expect(line).toMatch(STORED);
		}
	});

	test("Timer_Looting stops only when a newer timer replaced it", () => {
		expect(body("Timer_Looting")).toMatch(GUARD);
	});

	test("each loot kind is found and collected", () => {
		const timer = body("Timer_Looting");
		for (const { collect, kind, name } of KINDS) {
			expect(looting).toContain(`StrContains(name, "${name}")`);
			expect(looting).toContain(`return ${kind};`);
			const collected = new RegExp(
				`case ${kind}:\\s*\\{\\s*${collect}\\(client, pickup\\);`
			);
			expect(timer).toMatch(collected);
		}
	});
});
