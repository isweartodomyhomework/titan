// Dispenser theme music (game/tf/addons/sourcemod/scripting/titan-effects/
// dispenser.sp) must stop when the dispenser goes (issue #650). Each loop
// starts several copies of the theme, and a stop message silences only one
// playing copy on the client, so the stop must be sent at least once per copy
// of this loop and the last one. Every way out of the world must stop it.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const STOP_LOOP = /for \([^)]*DISPENSER_STOPS[^)]*\)\s*\{\s*StopSound\(/u;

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
const DISPENSER = readFileSync(
	join(SCRIPTING, "titan-effects", "dispenser.sp"),
	"utf8"
);
const PLUGIN = readFileSync(join(SCRIPTING, "titan-effects.sp"), "utf8");

function define(name: string): string {
	const match = new RegExp(`^#define ${name} (.+)$`, "mu").exec(DISPENSER);
	if (!match?.[1]) {
		throw new Error(`dispenser.sp has no #define ${name}`);
	}
	return match[1].trim();
}

function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	if (start < 0) {
		throw new Error(`missing ${signature}`);
	}
	const open = source.indexOf("{", start);
	let depth = 0;
	for (let i = open; i < source.length; i += 1) {
		if (source[i] === "{") {
			depth += 1;
		} else if (source[i] === "}") {
			depth -= 1;
			if (depth === 0) {
				return source.slice(open, i + 1);
			}
		}
	}
	throw new Error(`unclosed ${signature}`);
}

describe("dispenser theme music stops with the dispenser (#650)", () => {
	test("each copy started is stopped, for this loop and the last one", () => {
		const copies = Number(define("DISPENSER_COPIES"));
		expect(copies).toBeGreaterThan(0);
		expect(define("DISPENSER_STOPS")).toBe("(DISPENSER_COPIES * 2)");
		expect(body(DISPENSER, "Action Timer_DispenserLoop")).toContain(
			"i < DISPENSER_COPIES"
		);
		const stop = body(DISPENSER, "void Dispenser_Stop(");
		expect(stop).toContain("i < DISPENSER_STOPS");
		expect(stop).toMatch(STOP_LOOP);
	});

	test("destroyed, detonated, removed and carried all stop it", () => {
		const init = body(DISPENSER, "void Dispenser_Init()");
		for (const event of [
			"object_destroyed",
			"object_detonated",
			"object_removed",
			"player_carryobject",
		]) {
			expect(init).toContain(`HookEvent("${event}", Event_DispenserGone`);
		}
	});

	test("any other removal stops it through OnEntityDestroyed", () => {
		expect(body(PLUGIN, "public void OnEntityDestroyed(int entity)")).toContain(
			"Dispenser_OnEntityDestroyed(entity);"
		);
		expect(
			body(DISPENSER, "void Dispenser_OnEntityDestroyed(int entity)")
		).toContain("Dispenser_Stop(entity);");
	});
});
