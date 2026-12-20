// What a map is played for, and which law codes need it (titantf/titan#776).
//
// The game server reads the objective from the loaded map (Attack on Teufort's
// `aot_objective` when AOT runs, else the TF2 game rules and logic entities;
// include/titan/law/map.inc) and sends it with the mission pool request, so a
// payload map never offers "Defend the Bomb". The names are AOT's
// (`AOT_Objective`): `bomb` an mvm_ map, `flag` CTF or Special Delivery,
// `payload` a cart, `points` control points, `hill` King of the Hill,
// `players` nothing to take (arena, Player Destruction, ...), `none` nothing
// known. The same table is in map.inc (Law_CodeFitsObjective); keep both equal.

export const MAP_OBJECTIVES = [
	"none",
	"bomb",
	"flag",
	"payload",
	"points",
	"hill",
	"players",
] as const;
export type MapObjective = (typeof MAP_OBJECTIVES)[number];

// The bomb carrier event fires for a robot carrying any flag in MvM, so an AOT
// CTF map ("Defend the Bomb in CTF") counts it too. A payload cart captures
// control points, so capture tasks fit payload maps.
const BOMB_CARRIER = ["bomb", "flag"] as const;
const CAPTURE = ["points", "hill", "payload"] as const;

/** Law codes that only fire on a map with one of these objectives. */
export const CODE_OBJECTIVES: Readonly<
	Record<string, readonly MapObjective[]>
> = {
	capture_block: CAPTURE,
	capture_flag: ["flag"],
	capture_point: CAPTURE,
	escort_score: ["payload"],
	kill_bomb_carrier: BOMB_CARRIER,
	kill_bomb_carrier_lvl1: BOMB_CARRIER,
	kill_bomb_carrier_lvl2: BOMB_CARRIER,
	kill_bomb_carrier_lvl3: BOMB_CARRIER,
	kill_capper: CAPTURE,
	kill_deliver_bomb: ["bomb"],
	push_payload: ["payload"],
	reset_bomb: ["bomb"],
};

/**
 * Can `code` happen on a map played for `objective`? An empty objective (an
 * old plugin, or not read yet) and a code with no objective always fit.
 */
export function codeFitsObjective(code: string, objective: string): boolean {
	const needs = CODE_OBJECTIVES[code];
	if (!needs || objective === "") {
		return true;
	}
	return (needs as readonly string[]).includes(objective);
}
