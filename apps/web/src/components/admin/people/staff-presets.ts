/**
 * Role presets of the /admin/staff grant form and the rules the server
 * applies on save (apps/server services/admin/staff.ts `flagsForRole`):
 * the role's own letter is added (`o` moderator, `b` admin, `z` owner) and
 * letters of a higher role are dropped. The presets follow the shared staff
 * sync spec (docs/game/STAFF-SYNC.md); an owner edits the ticks after.
 */
import { parseStaffFlags } from "./sourcemod-flags";

export type StaffRoleKey = "admin" | "mod" | "root";

/** The flag letter that makes each role on the website. */
export const ROLE_FLAG: Record<StaffRoleKey, string> = {
	admin: "b",
	mod: "o",
	root: "z",
};

const RANK: StaffRoleKey[] = ["mod", "admin", "root"];

/** Flags and immunity a new grant of the role starts with. */
export const ROLE_PRESETS: Record<
	StaffRoleKey,
	{ immunity: number; letters: string }
> = {
	admin: { immunity: 80, letters: "abcdefgjk" },
	mod: { immunity: 50, letters: "acdejko" },
	root: { immunity: 100, letters: "z" },
};

/** The flags shown as checkboxes, in SourceMod order (custom 2, 3 and 5 unused). */
export const FLAG_ORDER: readonly string[] = [..."abcdefghijklmnortz"];

/** "Kick players" for `c`. */
export const flagWord = (letter: string): string =>
	parseStaffFlags(letter).allows[0]?.label ?? letter;

/** `role`: set by the role, `higher`: needs a higher role, `free`: up to the owner. */
export function roleFlagState(
	role: StaffRoleKey,
	letter: string
): "free" | "higher" | "role" {
	if (ROLE_FLAG[role] === letter) {
		return "role";
	}
	const higher = RANK.slice(RANK.indexOf(role) + 1).map((r) => ROLE_FLAG[r]);
	return higher.includes(letter) ? "higher" : "free";
}

/** The letters the server will store for `role` (own letter in, higher out). */
export function lettersForRole(role: StaffRoleKey, letters: string): string {
	const kept = FLAG_ORDER.filter(
		(l) => letters.includes(l) && roleFlagState(role, l) === "free"
	);
	return [...kept, ROLE_FLAG[role]].sort().join("");
}

/** The stored form, "abcdefgjk:80" (no number for immunity 0). */
export function formatGrantFlags(
	role: StaffRoleKey,
	letters: string,
	immunity: number
): string {
	const n = Math.max(0, Math.min(100, Math.round(immunity)));
	const out = lettersForRole(role, letters);
	return n > 0 ? `${out}:${n}` : out;
}
