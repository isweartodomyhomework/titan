// Staff sync push (docs/game/STAFF-SYNC.md): after an admin grant or a ban
// changes on the website, every ONLINE game server the change covers gets
// `sm_reloadadmins` through the RCON command queue (legacy `rcon` table, the
// plugin polls it). titan-admin answers it by refetching `roles,bans` for
// every connected player: new flags apply and a newly banned player is
// kicked. The rev watches (server-admin/sections.ts) already push the one
// player's sections; this covers servers whose stream is behind and players
// whose cache the plugin must re-check. Offline servers need nothing: they
// fetch fresh sections when players connect (map change included).
import { GameServerModel, type mongoose, RconCommandModel } from "@hype/db";
import { normalizeServers, scopeCovers } from "@hype/db/lib/server-scope";

import { queueRconCommand } from "../servers/game";
import { getLivePings } from "../servers/live";

export const STAFF_SYNC_COMMAND = "sm_reloadadmins";
/** `RconCommand.issuerJob` of these commands (hidden from the staff RCON list). */
export const STAFF_SYNC_JOB = "staff-sync";

export interface StaffSyncIssuer {
	steamId?: string | null;
	userId?: mongoose.Types.ObjectId | string | null;
}

/**
 * Queue `sm_reloadadmins` on the online servers covered by any of `scopes`
 * (`["*"]`, server ids, `tag:<mode>`; null/empty = every server). A server
 * with the command already waiting is skipped. Best effort: the change is
 * saved either way, so a failure returns no servers instead of throwing.
 * Returns the ids of the servers queued.
 */
export async function queueStaffRefresh(
	scopes: readonly (readonly string[] | null | undefined)[],
	issuer: StaffSyncIssuer = {},
	now = Date.now()
): Promise<string[]> {
	try {
		const live = await getLivePings(now);
		const liveIds = [...new Set(live.map((p) => String(p.serverId)))];
		if (liveIds.length === 0) {
			return [];
		}
		const servers = await GameServerModel.find({ _id: { $in: liveIds } })
			.select({ tags: 1 })
			.lean();
		const wanted = scopes.map((s) => normalizeServers(s));
		const covered = servers.filter((s) =>
			wanted.some((scope) => scopeCovers(scope, s))
		);
		if (covered.length === 0) {
			return [];
		}
		const waiting = new Set(
			(
				await RconCommandModel.find({
					command: STAFF_SYNC_COMMAND,
					issued: false,
					serverId: { $in: covered.map((s) => s._id) },
				})
					.select({ serverId: 1 })
					.lean()
			).map((c) => String(c.serverId))
		);
		const queued: string[] = [];
		for (const server of covered) {
			const id = String(server._id);
			if (waiting.has(id)) {
				continue;
			}
			// biome-ignore lint/performance/noAwaitInLoops: a handful of servers
			await queueRconCommand({
				command: STAFF_SYNC_COMMAND,
				issuerJob: STAFF_SYNC_JOB,
				issuerSteamId: issuer.steamId ?? null,
				issuerUserId: issuer.userId ?? null,
				serverId: server._id,
			});
			queued.push(id);
		}
		return queued;
	} catch {
		return [];
	}
}
