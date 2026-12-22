// server-admin: the `roles` snapshot section (legacy role.sp `SELECT flags,
// expire FROM role`) and the staff rights of in-game actors (§9.3 item 7).
//
// Flags are merged from every source the website keeps:
// - `RoleGrant` (legacy `role` table): the single source of truth for staff
//   (written by /admin/staff, `User.role` is derived from it by core
//   `syncRoleGrant`): raw SourceMod flags + immunity;
// - the site role when the grant has no flags (mod/admin → the manage.php
//   default flags, root → `z`);
// - Titan+ (`Profile.plusUntil` in the future → custom4 + custom6, `rt`).
// Admins and root (the grant's `b` / `z`, or the site role without grant
// flags) get every flag but root, `ADMIN_GAME_FLAGS` (a–t); `z` is never sent,
// so no game server has a root tier (#1312). Mods keep their own letters.
// Expired grants contribute nothing (legacy `isActive(expire)`; the core
// `core-expire-role-grants` job demotes `User.role` once they expire).
// A grant limited to other servers (`RoleGrant.servers`, docs/game/STAFF-SYNC.md)
// gives no flags on the calling server, and no site-role fallback either. That
// holds for an expired grant too: until the expiry job has demoted the site
// role, it never gives rights on a server the grant did not cover. The calling
// server is required, so no caller can read rights without a scope check.
import {
	hasRole,
	highestRole,
	outranks,
	type Role,
} from "@hype/auth/lib/roles";
import {
	type mongoose,
	ProfileModel,
	RoleGrantModel,
	UserModel,
} from "@hype/db";
import {
	ALL_SERVERS,
	normalizeServers,
	type ScopedServer,
	scopeCovers,
} from "@hype/db/lib/server-scope";
import { PLUS_GAME_FLAGS, type RolesSection } from "@hype/game-contract";
import type { z } from "zod";
import { ADMIN_GAME_FLAGS, DEFAULT_STAFF_FLAGS } from "../../admin/staff";
import { isPlusActive } from "../../core/badges";
import { isGrantActive, parseFlags, roleFromFlags } from "../../core/roles";
import { toUnix } from "./util";

type RolesBody = z.infer<typeof RolesSection>;

/** Union of flag letters, alphabetical (deterministic). */
function mergeLetters(...sets: string[]): string {
	const letters = new Set<string>();
	for (const set of sets) {
		for (const ch of set) {
			if (ch >= "a" && ch <= "z") {
				letters.add(ch);
			}
		}
	}
	return [...letters].sort().join("");
}

function earliest(a: Date | null, b: Date | null | undefined): Date | null {
	if (!b) {
		return a;
	}
	return !a || b.getTime() < a.getTime() ? b : a;
}

/** Fallback flags of a site role whose RoleGrant has no flags. */
function siteRoleFlags(role: Role): string {
	if (role === "root") {
		return "z:100";
	}
	return role === "user" ? "" : DEFAULT_STAFF_FLAGS;
}

export interface RolesInput {
	profile?: { plusUntil?: Date | null; userId?: unknown } | null;
	/** The calling game server: only rights that cover it are returned. */
	server: ScopedServer;
	steamId: string;
	userId?: mongoose.Types.ObjectId | string | null;
}

/** Compute the `roles` section of a player (also used for actor rights). */
export async function loadRoles(
	input: RolesInput,
	now = new Date()
): Promise<RolesBody> {
	const userId =
		input.userId ??
		(input.profile?.userId as mongoose.Types.ObjectId | undefined) ??
		null;
	const [grant, user, profile] = await Promise.all([
		RoleGrantModel.findOne({ steamId: input.steamId }).lean(),
		userId
			? UserModel.findById(userId).select({ role: 1 }).lean()
			: UserModel.findOne({ steamId: input.steamId })
					.select({ role: 1 })
					.lean(),
		input.profile === undefined
			? ProfileModel.findOne({ steamId: input.steamId })
					.select({ plusUntil: 1 })
					.lean()
			: input.profile,
	]);
	const siteRole = highestRole(user?.role);
	let letters = "";
	let immunity = 0;
	let group = "";
	let expiresAt: Date | null = null;
	// The staff level the flags come from: the grant's letters, else the site role.
	let level: Role = "user";
	const active = grant ? isGrantActive(grant, now) : false;
	// The scope of the grant row, active or not: an expired grant for one
	// server must not turn into the site-role fallback on every server.
	const servers = grant ? normalizeServers(grant.servers) : [ALL_SERVERS];
	const scopedOut = !scopeCovers(servers, input.server);

	if (grant && active && !scopedOut) {
		const parsed = parseFlags(grant.flags);
		letters = mergeLetters(letters, parsed.flags);
		immunity = Math.max(immunity, grant.immunity ?? 0, parsed.immunity);
		group = parsed.flags;
		expiresAt = earliest(expiresAt, grant.expiresAt);
		level = roleFromFlags(parsed.flags);
	}
	if (!(letters || scopedOut) && siteRole !== "user") {
		const parsed = parseFlags(siteRoleFlags(siteRole));
		letters = parsed.flags;
		immunity = Math.max(immunity, parsed.immunity);
		level = siteRole;
	}
	if (hasRole(level, "admin")) {
		letters = mergeLetters(letters, ADMIN_GAME_FLAGS);
	}
	if (level === "root") {
		// Without `z` the owner is kept out of admins' reach by immunity alone.
		immunity = 100;
	}
	// SourceMod root stays on the website (site role); no game server gets it.
	letters = letters.replaceAll("z", "");
	const plusUntil = profile?.plusUntil ?? null;
	if (isPlusActive(plusUntil, now)) {
		letters = mergeLetters(letters, PLUS_GAME_FLAGS);
		expiresAt = letters === PLUS_GAME_FLAGS ? plusUntil : expiresAt;
	}
	return {
		expiresAt: toUnix(expiresAt),
		flags: letters,
		// Legacy role.sp looked up an admin group named like the raw flags; only
		// meaningful while the grant is the only source.
		group: group === letters ? group : "",
		immunity: Math.min(immunity, 100),
		servers,
		siteRole,
	};
}

export interface StaffRights {
	ban: boolean;
	flags: string;
	immunity: number;
	root: boolean;
	/** Where the rights come from: ["*"], or the entries of a limited grant. */
	servers: string[];
	siteRole: Role;
	unban: boolean;
}

/**
 * In-game staff rights (SourceMod: `d` ban, `e` unban; or the site role).
 * `root` is the owner's site role: game flags never carry `z` (#1312). On
 * `server`, a grant limited to other servers gives no rights there.
 */
export async function staffRights(
	steamId: string,
	userId: mongoose.Types.ObjectId | string | null,
	now: Date,
	server: ScopedServer
): Promise<StaffRights> {
	const roles = await loadRoles({ server, steamId, userId }, now);
	const siteRole = highestRole(roles.siteRole);
	const covered = scopeCovers(roles.servers, server);
	const rank = (min: Role) => covered && hasRole(siteRole, min);
	const root = rank("root");
	return {
		ban: root || roles.flags.includes("d") || rank("mod"),
		flags: roles.flags,
		immunity: roles.immunity,
		root,
		servers: roles.servers,
		siteRole,
		unban: root || roles.flags.includes("e") || rank("admin"),
	};
}

/**
 * True when `actor` may act on `target` (SourceMod `CanAdminTarget`): root
 * always; otherwise the target's immunity and site rank must be below the actor's.
 */
export function canTarget(actor: StaffRights, target: StaffRights): boolean {
	if (actor.root) {
		return true;
	}
	if (target.root) {
		return false;
	}
	if (target.immunity > actor.immunity) {
		return false;
	}
	return (
		!hasRole(target.siteRole, "mod") ||
		outranks(actor.siteRole, target.siteRole)
	);
}
