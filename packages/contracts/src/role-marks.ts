/**
 * Role marks (#766, #767): the staff, Titan+ and Contributor markers next to
 * a player's name on the website and in the launcher. Each one is a small
 * coloured symbol, like the role markers in game chat (titan-chat
 * format.sp: a pink heart for Titan+, a red star for developers); the name
 * of the role shows only in the tooltip.
 *
 * | mark        | symbol         | colour                                 |
 * |-------------|----------------|----------------------------------------|
 * | Admin       | filled star    | the in-game Admin purple               |
 * | Mod         | filled star    | the in-game Mod green, darkened        |
 * | Titan+      | filled heart   | the in-game Titan+ pink                |
 * | Contributor | outlined star  | the in-game developer star red         |
 *
 * Every colour keeps at least 3:1 contrast on both the light and the dark
 * page, so one value serves both themes (WCAG 1.4.11 for graphics).
 *
 * The owner ("root") wears the Admin mark and is called "Admin" everywhere.
 * Only the label is shared: the owner-only rights stay with the root role
 * (packages/auth role-rank, apps/server core/badges).
 */

export type RoleMarkKind = "admin" | "contributor" | "mod" | "plus";

/** The staff / Titan+ badge the server sends (precedence root > admin > mod > plus). */
export type StaffBadge = "root" | "admin" | "mod" | "plus";

export type RoleMarkShape = "heart" | "star" | "star-outline";

export interface RoleMarkLook {
	/** CSS colour of the symbol. */
	color: string;
	label: string;
	shape: RoleMarkShape;
}

export const ROLE_MARKS: Record<RoleMarkKind, RoleMarkLook> = {
	admin: { color: "#8a45ee", label: "Admin", shape: "star" },
	contributor: {
		color: "#eb2b2b",
		label: "Contributor",
		shape: "star-outline",
	},
	mod: { color: "#3a9c30", label: "Mod", shape: "star" },
	plus: { color: "#ef4293", label: "Titan+", shape: "heart" },
};

/** The mark a staff / Titan+ badge shows: the owner wears Admin's. */
export function roleMarkOf(
	badge: StaffBadge
): Exclude<RoleMarkKind, "contributor"> {
	return badge === "root" ? "admin" : badge;
}

/** The player-facing name of a staff / Titan+ badge ("Admin" for the owner too). */
export function staffBadgeLabel(badge: StaffBadge): string {
	return ROLE_MARKS[roleMarkOf(badge)].label;
}
