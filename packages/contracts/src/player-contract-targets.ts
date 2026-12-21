/**
 * Workshop contract task targets (titantf/titan#1003): the weapons, weapon
 * groups, map types and kill types a task of a player contract may name, each
 * "any" (empty), a group or a list of picks. Zod free, shared by the designer
 * and the server, which turns them into the task's LawFilter:
 *
 * - weapons and weapon groups become `self.weaponClasses` (entity classnames)
 *   and `self.weapons` (item definition indexes); the plugin counts a hit when
 *   either list names the weapon that did it (law/match.inc Law_WeaponMatches);
 * - map types become `maps.any` "contains" rules next to the exact map picks
 *   (`pl_` matches pl_upward and workshop/pl_upward.ugc1);
 * - kill types become `killTypes.any` (TF2 `customkill` ids, tf2_stocks.inc
 *   TF_CUSTOM_*), which the plugin passes with kill and assist codes only.
 *
 * Servers are picked from the API's own list (options.servers) and checked by
 * the API when it counts progress, so they are not here.
 */
import type { PlayerContractClass } from "./player-contract-rules";
import {
	ALL_CLASSES as ALL,
	PLAYER_CONTRACT_WEAPON_GROUPS,
	PLAYER_CONTRACT_WEAPONS,
} from "./player-contract-weapons";

/** How many of each target one task may name (the plugin's list sizes fit them). */
export const PLAYER_CONTRACT_TARGET_LIMITS = {
	killTypes: 4,
	mapTypes: 3,
	servers: 5,
	weaponGroups: 4,
	weapons: 8,
} as const;

/** The plugin's "|a|b|" weapon classname list is 512 characters (LAW_SET_LEN). */
export const PLAYER_CONTRACT_WEAPON_CLASSNAME_CHARS = 500;
/** The plugin reads at most 32 ids per list (LAW_MAX_IDS). */
export const PLAYER_CONTRACT_MAX_IDS = 32;

/** Map types: a map name prefix, matched anywhere in the map's name. */
export const PLAYER_CONTRACT_MAP_TYPES = {
	arena: { label: "Arena", pattern: "arena_" },
	cp: { label: "Control Point", pattern: "cp_" },
	ctf: { label: "Capture the Flag", pattern: "ctf_" },
	koth: { label: "King of the Hill", pattern: "koth_" },
	mvm: { label: "Mann vs. Machine", pattern: "mvm_" },
	pass: { label: "PASS Time", pattern: "pass_" },
	pd: { label: "Player Destruction", pattern: "pd_" },
	pl: { label: "Payload", pattern: "pl_" },
	plr: { label: "Payload Race", pattern: "plr_" },
	sd: { label: "Special Delivery", pattern: "sd_" },
	vsh: { label: "Versus Saxton Hale", pattern: "vsh_" },
	zi: { label: "Zombie Infection", pattern: "zi_" },
} as const satisfies Record<string, { label: string; pattern: string }>;
export type PlayerContractMapType = keyof typeof PLAYER_CONTRACT_MAP_TYPES;

/**
 * Kill types: TF2 `customkill` ids (TF_CUSTOM_*). The plugin sends them with
 * these codes only, so the designer offers kill types on them alone.
 */
export const PLAYER_CONTRACT_KILL_TYPE_CODES = [
	"assist",
	"kill",
	"kill_crit",
	"kill_minicrit",
	"kill_rocketjump",
] as const;

interface KillTarget {
	classes: readonly PlayerContractClass[];
	ids: readonly number[];
	label: string;
}

export const PLAYER_CONTRACT_KILL_TYPES = {
	backstab: { classes: ["spy"], ids: [2], label: "backstabs" },
	bleed: { classes: ALL, ids: [34], label: "bleed kills" },
	burning: { classes: ALL, ids: [3, 8, 17, 18, 79], label: "burn kills" },
	charge: { classes: ["demoman"], ids: [23], label: "shield charge kills" },
	decapitation: { classes: ALL, ids: [20, 51], label: "decapitations" },
	headshot: {
		classes: ["sniper", "spy"],
		ids: [1, 14, 51],
		label: "headshots",
	},
	sentry: { classes: ["engineer"], ids: [30], label: "sentry kills" },
	spell: {
		classes: ALL,
		ids: [65, 66, 67, 68, 69, 70, 71, 72, 73, 74],
		label: "spell kills",
	},
	stomp: { classes: ["soldier", "pyro"], ids: [45], label: "stomps" },
	taunt: {
		classes: ALL,
		ids: [7, 9, 10, 13, 15, 21, 24, 29, 33, 38, 52, 62, 82],
		label: "taunt kills",
	},
	telefrag: { classes: ALL, ids: [16], label: "telefrags" },
} as const satisfies Record<string, KillTarget>;
export type PlayerContractKillType = keyof typeof PLAYER_CONTRACT_KILL_TYPES;

const keysOf = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];

export const PLAYER_CONTRACT_WEAPON_GROUP_IDS = keysOf(
	PLAYER_CONTRACT_WEAPON_GROUPS
);
export const PLAYER_CONTRACT_WEAPON_IDS = keysOf(PLAYER_CONTRACT_WEAPONS);
export const PLAYER_CONTRACT_MAP_TYPE_IDS = keysOf(PLAYER_CONTRACT_MAP_TYPES);
export const PLAYER_CONTRACT_KILL_TYPE_IDS = keysOf(PLAYER_CONTRACT_KILL_TYPES);

export const playerContractTakesKillTypes = (code: string): boolean =>
	(PLAYER_CONTRACT_KILL_TYPE_CODES as readonly string[]).includes(code);

const lookup = <T extends Record<string, { label: string }>>(
	table: T,
	id: string
): T[keyof T] | undefined =>
	Object.hasOwn(table, id) ? table[id as keyof T] : undefined;

export const weaponGroupOf = (id: string) =>
	lookup(PLAYER_CONTRACT_WEAPON_GROUPS, id);
export const weaponOf = (id: string) => lookup(PLAYER_CONTRACT_WEAPONS, id);
export const mapTypeOf = (id: string) => lookup(PLAYER_CONTRACT_MAP_TYPES, id);
export const killTypeOf = (id: string) =>
	lookup(PLAYER_CONTRACT_KILL_TYPES, id);

/** The wildcard targets of a task (every list empty = any). */
export interface PlayerContractTargets {
	killTypes?: readonly string[];
	mapTypes?: readonly string[];
	/** Display names of the picked servers (the API stores their ids). */
	serverNames?: readonly string[];
	weaponGroups?: readonly string[];
	weapons?: readonly string[];
}

const or = (words: readonly string[]) =>
	words.length <= 2
		? words.join(" or ")
		: `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;

/** "with Rocket launchers or Direct Hit" (null: any weapon). */
export function weaponWords(t: PlayerContractTargets): string | null {
	const labels = [
		...(t.weaponGroups ?? []).map((id) => weaponGroupOf(id)?.label ?? id),
		...(t.weapons ?? []).map((id) => weaponOf(id)?.label ?? id),
	];
	return labels.length > 0 ? `with ${or(labels)}` : null;
}

/** "by headshots or backstabs" (null: any kill). */
export function killTypeWords(t: PlayerContractTargets): string | null {
	const labels = (t.killTypes ?? []).map((id) => killTypeOf(id)?.label ?? id);
	return labels.length > 0 ? `by ${or(labels)}` : null;
}

/** "any Payload or Arena map" (null: no map type). */
export function mapTypeWords(t: PlayerContractTargets): string | null {
	const labels = (t.mapTypes ?? []).map((id) => mapTypeOf(id)?.label ?? id);
	return labels.length > 0 ? `any ${or(labels)} map` : null;
}

/** "on Titan #1 or Titan #2" (null: any server). */
export function serverWords(t: PlayerContractTargets): string | null {
	const names = t.serverNames ?? [];
	return names.length > 0 ? `on ${or(names)}` : null;
}
