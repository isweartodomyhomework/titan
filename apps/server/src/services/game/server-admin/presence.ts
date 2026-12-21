// server-admin: `admin.presence` (#1164), the staff on a game server every
// 5 minutes from titan-admin. A listed player's `activeSeconds` (in game, not
// idle, at least one other human on; the plugin samples that) count as
// active admin time when they hold a staff grant (or staff site role) that
// covers this server. The in-game flags in the payload are not trusted for
// that; the rights are read again here. The `GameEvent` row keeps the payload
// (admin class, 400 days) with the active staff in its audit fields; admin XP
// (`server_time`, admin-xp/hooks-presence.ts) is counted from them.
import { adminPresence } from "@hype/game-contract";

import { gamePresenceXp } from "../../admin-xp/hooks-presence";
import { registerEvent } from "../core/registry";
import { type StaffRights, staffRights } from "./roles";

/** Staff rights that make time on a server admin time. */
export function isServerStaff(rights: StaffRights): boolean {
	return rights.root || rights.ban || rights.flags.includes("b");
}

export function registerAdminPresence(): void {
	registerEvent(adminPresence, async (ctx, p) => {
		const candidates = p.staff.filter((entry) => entry.activeSeconds > 0);
		const rights = await Promise.all(
			candidates.map((entry) =>
				staffRights(entry.steamId, null, ctx.occurredAt, ctx.server)
			)
		);
		const active = candidates
			.filter((_, i) => {
				const r = rights[i];
				return r !== undefined && isServerStaff(r);
			})
			.map((entry) => ({
				seconds: entry.activeSeconds,
				steamId: entry.steamId,
			}));
		ctx.audit({ active, humans: p.humans });
		gamePresenceXp(ctx, p.humans, active);
		return { active: active.length };
	});
}
