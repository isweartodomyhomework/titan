// Sponsored servers (titantf/titan#672 S2): one row per registry game server
// that a player sponsors, keyed by the GameServer `_id` instead of its IP.
//
// A row comes from a paid Startup order (`source: "order"`, filled by the
// sponsored-servers-sync job) or is adopted by staff without a ticket or
// order (`source: "adopted"`, #956). Removing a sponsor sets `active` to false
// and keeps the row as history. The XP perks of a sponsored server look the
// sponsor up here (services/servers/sponsored/lookup.ts).
import {
	SPONSOR_NOTE_MAX,
	SPONSORED_CO_ADMINS_MAX,
	SPONSORED_SERVER_PLANS,
	SPONSORED_SERVER_SOURCES,
} from "@hype/contracts/staff-sponsored-servers";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const sponsoredServerSchema = new Schema(
	{
		/** False once the sponsor ended or staff removed it; the row stays. */
		active: { default: true, type: Boolean },
		/** SteamIDs the owner lets run the server with them. */
		coAdminSteamIds: {
			default: [],
			type: [String],
			validate: {
				message: `At most ${SPONSORED_CO_ADMINS_MAX} co-admins.`,
				validator: (value: string[]) => value.length <= SPONSORED_CO_ADMINS_MAX,
			},
		},
		/** When the sponsor ended (order over, paid time over, removed). */
		endedAt: { default: null, type: Date },
		/** The sponsored registry server; one row per server. */
		gameServerId: {
			ref: "GameServer",
			required: true,
			type: ObjectId,
			unique: true,
		},
		/** Staff note (why it was adopted, who agreed it). */
		note: {
			default: "",
			maxlength: SPONSOR_NOTE_MAX,
			trim: true,
			type: String,
		},
		/** The Startup order it came from (`source: "order"`). */
		orderId: { default: null, ref: "StartupOrder", type: ObjectId },
		/** Last paid moment; null for no end date. */
		paidUntil: { default: null, type: Date },
		plan: {
			default: "Monthly",
			enum: SPONSORED_SERVER_PLANS,
			type: String,
		},
		/**
		 * Staff member who removed the sponsor. Set, the sync job leaves the
		 * row inactive even while its order is still active.
		 */
		removedById: { default: null, ref: "User", type: ObjectId },
		source: { enum: SPONSORED_SERVER_SOURCES, required: true, type: String },
		startedAt: { default: Date.now, type: Date },
		/** The owner's SteamID64, denormalized. */
		steamId: { default: "", type: String },
		/** The owner (titan user id). */
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "sponsored_servers", timestamps: true }
);
sponsoredServerSchema.index({ active: 1, source: 1 });
sponsoredServerSchema.index({ userId: 1 });

export const SponsoredServerModel = defineModel(
	"SponsoredServer",
	sponsoredServerSchema
);
export type SponsoredServer = InferSchemaType<typeof sponsoredServerSchema>;
