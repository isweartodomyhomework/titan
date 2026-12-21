// titan's staff on partner servers titan trusts (titantf/titan#57): Renown and
// its Attack on Teufort servers run titan-partner, which pulls this list with
// a signed GET (`GET /api/partner/v1/staff`, payload the empty string) and
// makes each entry a SourceMod admin, so nobody hand-edits admins_simple.ini
// there.
//
// - Off per server until staff set `titanStaff` on its PartnerServer row
//   (PATCH /api/admin/partner-servers/:id): `enabled: false`, no admins.
// - The staff are the site's mods, admins and root (`User.role`, derived from
//   the RoleGrant by core `syncRoleGrant`). Each gets the flags `loadRoles`
//   gives on titan's own servers for a server in no mode: grants limited to
//   chosen servers or modes give nothing here, admins and root get a to t,
//   never `z`, mods keep their letters, Titan+ is left out.
// - Removed or expired staff drop out of the list; the plugin rebuilds its
//   admin cache when the list changes, so they lose the flags there too.
// - A paused server still gets the list (pausing is about XP); a revoked or
//   unknown key, or a bad signature, is answered 401.
import { staffRoleQuery } from "@hype/auth";
import { DomainError } from "@hype/contracts/errors";
import {
	PARTNER_STAFF_REFRESH_S,
	type PartnerStaff,
	type PartnerStaffAdmin,
} from "@hype/contracts/partner-xp";
import { type mongoose, PartnerServerModel, UserModel } from "@hype/db";
import { isSteamId64, toSteam3 } from "@hype/db/lib/steamid";

import { loadRoles } from "../game/server-admin/roles";
import { partnerIdFromAuth, signatureValid, timestampFresh } from "./keys";

/** The staff list is the same for every partner: built at most this often. */
const STAFF_CACHE_MS = 60_000;

export interface PartnerStaffRequest {
	authorization: string | undefined;
	signature: string | undefined;
	timestamp: string | undefined;
}

interface PartnerStaffServerRow {
	_id: mongoose.Types.ObjectId;
	keyHash: string;
	status: string;
	titanStaff?: boolean;
}

interface StaffUserRow {
	_id: mongoose.Types.ObjectId;
	name?: string;
	steamId?: string;
}

const denied = () =>
	new DomainError(401, "UNAUTHORIZED", "Invalid partner signature");

let cache: { admins: PartnerStaffAdmin[]; at: number } | null = null;

/** Forget the cached staff list (tests). */
export function clearPartnerStaffCache(): void {
	cache = null;
}

/** titan's staff and their game flags on a server in no mode (see above). */
export async function titanStaffAdmins(
	now = new Date()
): Promise<PartnerStaffAdmin[]> {
	if (cache && now.getTime() - cache.at < STAFF_CACHE_MS) {
		return cache.admins;
	}
	const users = await UserModel.find(
		{ role: staffRoleQuery(), steamId: { $exists: true } },
		{ name: 1, steamId: 1 }
	)
		.sort({ steamId: 1 })
		.lean<StaffUserRow[]>();
	// A scope key no grant can name: only grants for every server cover it.
	const server = { _id: "partner", tags: [] };
	const rows = await Promise.all(
		users
			.filter((u) => isSteamId64(u.steamId))
			.map(async (u) => {
				const steamId64 = u.steamId as string;
				const roles = await loadRoles(
					{ profile: null, server, steamId: steamId64, userId: u._id },
					now
				);
				return {
					flags: roles.flags,
					immunity: roles.immunity,
					name: (u.name ?? "").slice(0, 64),
					role: roles.siteRole,
					steamId3: toSteam3(steamId64),
					steamId64,
				};
			})
	);
	const admins = rows.filter((a) => a.flags !== "");
	cache = { admins, at: now.getTime() };
	return admins;
}

/** The answer to a partner server's signed `GET /staff`. */
export async function partnerStaffFor(
	req: PartnerStaffRequest,
	now = new Date()
): Promise<PartnerStaff> {
	const partnerId = partnerIdFromAuth(req.authorization);
	const nowS = Math.floor(now.getTime() / 1000);
	if (!(partnerId && req.timestamp && timestampFresh(req.timestamp, nowS))) {
		throw denied();
	}
	const server = await PartnerServerModel.findById(partnerId, {
		keyHash: 1,
		status: 1,
		titanStaff: 1,
	}).lean<PartnerStaffServerRow>();
	const input = {
		keyHash: server?.keyHash ?? "",
		partnerId,
		payload: "",
		timestamp: req.timestamp,
	};
	if (
		!server ||
		server.status === "revoked" ||
		!signatureValid(input, req.signature)
	) {
		throw denied();
	}
	if (!server.titanStaff) {
		return {
			admins: [],
			enabled: false,
			refreshSeconds: PARTNER_STAFF_REFRESH_S,
		};
	}
	return {
		admins: await titanStaffAdmins(now),
		enabled: true,
		refreshSeconds: PARTNER_STAFF_REFRESH_S,
	};
}
