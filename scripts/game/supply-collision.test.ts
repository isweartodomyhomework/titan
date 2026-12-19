// Supply prop collision (titan-supply, #925): every supply model has one row in
// globals.sp (model, scale, bounds at scale 1). The visible prop gets the box
// bounds × scale; an invisible native-size carrier does the physics. These pins
// keep each holiday's set complete and the carrier inside every box, so players
// and shots meet the visible model first. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
// A shot on the box hands its damage to the visible prop, then stops there.
const SHOT_DAMAGE_PASSED_ON =
	/SDKHooks_TakeDamage\(visible, [^;]*, false\);\n\t}\n\treturn Plugin_Handled;/;

const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const globals = read("titan-supply/globals.sp");
const physics = read("titan-supply/physics.sp");
const define = (name: string) => {
	const match = globals.match(new RegExp(`#define ${name} (-?[0-9.]+)`));
	expect(match).not.toBeNull();
	return Number(match?.[1]);
};

interface Row {
	maxs: number[];
	mins: number[];
	model: string;
	scale: number;
	slot: string;
}
const NUM = "(-?[0-9.]+)";
const ROW = new RegExp(
	`Supply_Row\\((g_\\w+(?:\\[\\w+\\])?),\\s*"([^"]*)",\\s*"([^"]*)",\\s*${new Array(6).fill(NUM).join(",\\s*")}\\);`,
	"g"
);
const MODEL_PATH = /^models\/.+\.mdl$/;
const OLD_OFFSETS = /g_flSupplyDropOffset|g_flFaucetOffset|MDLSIZE_VAULT/;
const OWN_PHYSICS = /CreateEntityByName\("prop_(physics|dynamic)/;
const CARRIER_SCALE = /DispatchKeyValue\(carrier, "modelscale"/;
const rows: Row[] = [...globals.matchAll(ROW)].map((m) => ({
	slot: m[1],
	model: m[2],
	scale: Number(m[3]),
	mins: [Number(m[4]), Number(m[5]), Number(m[6])],
	maxs: [Number(m[7]), Number(m[8]), Number(m[9])],
}));
const row = (slot: string) => {
	const found = rows.filter((r) => r.slot === slot);
	expect(found.length).toBe(1);
	return found[0];
};

const HOLIDAYS = [
	"HOLIDAY_NONE",
	"HOLIDAY_APRILFOOLS",
	"HOLIDAY_BIRTHDAY",
	"HOLIDAY_HALLOWEEN",
	"HOLIDAY_CHRISTMAS",
];
const FAUCETS = Array.from({ length: 8 }, (_, i) => `g_Faucet[${i}]`);
const CARRIED = [
	...HOLIDAYS.map((h) => `g_SupplyDrop[${h}]`),
	...HOLIDAYS.map((h) => `g_SupplyChest[${h}]`),
	"g_Vault",
	...FAUCETS,
];

describe("supply model tables in titan-supply/globals.sp", () => {
	test("each holiday has a drop, a chest and a gem row; the vault and 8 faucet tiers have one", () => {
		for (const h of HOLIDAYS) {
			row(`g_SupplyDrop[${h}]`);
			row(`g_SupplyChest[${h}]`);
			row(`g_GemHoliday[${h}]`);
		}
		row("g_Vault");
		for (const f of FAUCETS) {
			row(f);
		}
		expect(globals).toContain("Supply_Tables();");
	});

	test("rows have a model, a positive scale and bounds with mins below maxs", () => {
		for (const r of rows) {
			expect(Number.isFinite(r.scale) && r.scale > 0).toBe(true);
			if (r.slot === "g_GemHoliday[HOLIDAY_NONE]") {
				continue; // plain gems: own model list and box
			}
			expect(r.model).toMatch(MODEL_PATH);
			for (const k of [0, 1, 2]) {
				expect(r.mins[k]).toBeLessThan(r.maxs[k]);
			}
		}
	});

	test("the carrier lies inside every carried box, so players and shots meet the visible model first", () => {
		const half = define("SUPPLY_CARRIER_HALF");
		const height = define("SUPPLY_CARRIER_HEIGHT");
		for (const slot of CARRIED) {
			const r = row(slot);
			for (const k of [0, 1]) {
				expect(-r.mins[k] * r.scale).toBeGreaterThan(half);
				expect(r.maxs[k] * r.scale).toBeGreaterThan(half);
			}
			expect((r.maxs[2] - r.mins[2]) * r.scale).toBeGreaterThan(height);
		}
	});

	test("no supply prop uses the old offsets or its own scaled physics", () => {
		const supply = [
			"supplydrop.sp",
			"supplychest.sp",
			"vault.sp",
			"faucet.sp",
		].map((f) => read(`titan-supply/${f}`));
		expect(globals).not.toMatch(OLD_OFFSETS);
		for (const src of supply) {
			expect(src).toContain("Supply_CreateCarrier(");
			expect(src).toContain("Supply_CreateVisible(");
			expect(src).not.toMatch(OWN_PHYSICS);
		}
	});

	test("the visible prop gets the row's box and the carrier collides with the world only", () => {
		expect(physics).toContain(
			'DispatchKeyValue(carrier, "model", MDL_SUPPLY_CARRIER);'
		);
		expect(physics).not.toMatch(CARRIER_SCALE);
		expect(physics).toContain(
			"SetEntityCollisionGroup(carrier, SUPPLY_COLLISION_DEBRIS);"
		);
		expect(physics).toContain("Supply_SetCollisionBox(visible, row, ang[1]);");
		expect(physics).toContain(
			'SetEntProp(entity, Prop_Send, "m_nSolidType", SUPPLY_SOLID_BBOX);'
		);
		// SOLID_OBB_YAW boxes let swept player hulls through: players walked
		// straight through the Christmas tree on a live server with it.
		expect(physics).not.toContain("SOLID_OBB_YAW 4");
		expect(physics).toContain("Supply_YawBox(mins, maxs, yaw);");
	});

	test("supply props spawn square to the world, so the box matches the model", () => {
		// A world-aligned box around a model at 45 degrees is up to ~36 units
		// wider than the model (the Halloween coffin), so players stop short.
		expect(physics).toContain("return 90.0 * float(GetRandomInt(0, 3));");
		for (const f of [
			"supplydrop.sp",
			"supplychest.sp",
			"vault.sp",
			"faucet.sp",
		]) {
			const src = read(`titan-supply/${f}`);
			expect(src).toContain("ang[1] = Supply_RandomYaw();");
			expect(src).not.toContain("GetRandomFloat(0.0, 360.0)");
		}
	});

	test("every visible prop gets a shot box that passes shots on to it", () => {
		// Bullet traces test hitboxes, which modelscale throws off: the Christmas
		// tree (scale 0.5) took no bullet, and scaled-up props caught shots in
		// the air beside them. A model-less box is hit on its box, so it is the
		// only solid part and the scaled model stays out of every trace.
		const titan = read("titan-supply.sp");
		const util = read("titan-supply/util.sp");
		expect(physics).toContain(
			"if (Supply_CreateShotBox(carrier, visible, row, ang[1], pos))"
		);
		expect(physics).toContain('SetVariantString("self.AddSolidFlags(4)");');
		expect(physics).toContain('AcceptEntityInput(visible, "RunScriptCode");');
		expect(physics).toContain('CreateEntityByName("info_target")');
		// Sized through the engine: bare m_vecMins/Maxs writes leave the box
		// filed at its empty spawn size, and players walked into the tree.
		expect(physics).toContain("if (!Supply_SizeShotBox(box, row, yaw))");
		expect(physics).toContain(
			'"self.SetSolid(%d);self.SetSize(Vector(%.3f,%.3f,%.3f),Vector(%.3f,%.3f,%.3f))"'
		);
		expect(physics).toContain('AcceptEntityInput(box, "RunScriptCode");');
		// Group NONE: players, bullets, melee, projectiles and blast lines all
		// meet the box (DEBRIS skips MASK_SOLID bullets, DEBRIS_TRIGGER players).
		expect(physics).toContain("#define SUPPLY_COLLISION_SHOTS 0");
		expect(physics).toContain(
			"SetEntityCollisionGroup(box, SUPPLY_COLLISION_SHOTS);"
		);
		// The model takes no blast of its own any more, so the box passes it on.
		expect(physics).not.toContain("DMG_BLAST");
		expect(physics).toMatch(SHOT_DAMAGE_PASSED_ON);
		expect(util).toContain("Supply_ShotTarget(TR_GetEntityIndex(trace))");
		expect(titan).toContain("Supply_ShotBoxDestroyed(entity);");
	});
});
