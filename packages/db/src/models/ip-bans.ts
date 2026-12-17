// IpBan: an IP address kept off the official game servers (#673). Written by
// a StAC ban, by staff in game (`sm_banip`) and on /admin/ip-bans.
// The address is personal data: staff pages only, never in a log line, a
// public answer or a message to players.
import { IP_BAN_SOURCES } from "@hype/contracts/ip-bans";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const ipBanSchema = new Schema(
	{
		/**
		 * The player ban this address belongs to. Such a row only counts while
		 * that ban is active, so every way to lift the ban frees the address too.
		 */
		banId: { ref: "Ban", type: ObjectId },
		/** Staff member who banned it (unset: StAC). */
		bannedById: { ref: "User", type: ObjectId },
		createdAt: { default: Date.now, type: Date },
		/**
		 * There is no permanent IP ban: every row ends, 365 days at most, also
		 * with a permanent player ban (createIpBan always sets it).
		 */
		expiresAt: { type: Date },
		ip: { required: true, type: String },
		reason: { default: "", type: String },
		revokedAt: { type: Date },
		revokedById: { ref: "User", type: ObjectId },
		/** Game server that sent the ban (unset: website). */
		serverId: { ref: "GameServer", type: ObjectId },
		source: { enum: IP_BAN_SOURCES, required: true, type: String },
		/** Player of the linked ban. */
		steamId: { type: String },
	},
	{ collection: "ip_bans", versionKey: false }
);
ipBanSchema.index({ createdAt: -1 });
ipBanSchema.index({ ip: 1, createdAt: -1 });
ipBanSchema.index({ banId: 1 });
ipBanSchema.index({ steamId: 1, createdAt: -1 });

export const IpBanModel = defineModel("IpBan", ipBanSchema);
export type IpBan = InferSchemaType<typeof ipBanSchema>;
