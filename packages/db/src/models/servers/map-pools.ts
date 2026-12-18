// Map pools: named map rotations that staff edit in the admin panel and game
// servers read from the Game API (titantf/titan#690). No user ids are kept
// here; who changed what is in the staff log.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

/**
 * Maps in play order; `offMissions` are popfile names without `.pop`. `group`
 * is the UMC group a map plays in ("" in a plain rotation).
 */
const poolMaps = {
	default: [],
	type: [
		new Schema(
			{
				group: { default: "", maxlength: 64, type: String },
				map: { maxlength: 63, required: true, trim: true, type: String },
				offMissions: { default: [], type: [String] },
			},
			{ _id: false }
		),
	],
};

/* -------------------------------------------------------------------------- */
/* MapPool                                                                     */
/* -------------------------------------------------------------------------- */
const mapPoolSchema = new Schema(
	{
		description: { default: "", maxlength: 300, trim: true, type: String },
		maps: poolMaps,
		name: { maxlength: 60, required: true, trim: true, type: String },
		/** Goes up by one with every save; an edit of an older one is refused. */
		revision: { default: 1, min: 1, required: true, type: Number },
	},
	{ collection: "server_map_pools", timestamps: true, versionKey: false }
);
// One pool per name, whatever its case.
mapPoolSchema.index(
	{ name: 1 },
	{ collation: { locale: "en", strength: 2 }, unique: true }
);

export const MapPoolModel = defineModel("MapPool", mapPoolSchema);
export type MapPool = InferSchemaType<typeof mapPoolSchema>;

/* -------------------------------------------------------------------------- */
/* MapPoolVersion - every saved version, so a save can be undone.              */
/* -------------------------------------------------------------------------- */
const mapPoolVersionSchema = new Schema(
	{
		/** What the save changed, in words. */
		change: { default: "", maxlength: 500, type: String },
		createdAt: { default: Date.now, type: Date },
		description: { default: "", type: String },
		maps: poolMaps,
		name: { required: true, type: String },
		poolId: { ref: "MapPool", required: true, type: ObjectId },
		revision: { min: 1, required: true, type: Number },
	},
	{ collection: "server_map_pool_versions", versionKey: false }
);
mapPoolVersionSchema.index({ poolId: 1, revision: -1 }, { unique: true });

export const MapPoolVersionModel = defineModel(
	"MapPoolVersion",
	mapPoolVersionSchema
);
export type MapPoolVersion = InferSchemaType<typeof mapPoolVersionSchema>;

/* -------------------------------------------------------------------------- */
/* MapPoolServer - which pool a server plays, and when it last read it.        */
/* -------------------------------------------------------------------------- */
const mapPoolServerSchema = new Schema(
	{
		/** Null: the server plays its own rotation file. */
		poolId: { default: null, ref: "MapPool", type: ObjectId },
		readAt: { default: null, type: Date },
		/** Pool and version the server got at `readAt`. */
		readPoolId: { default: null, type: ObjectId },
		readRevision: { default: null, type: Number },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
	},
	{ collection: "server_map_pool_servers", versionKey: false }
);
mapPoolServerSchema.index({ serverId: 1 }, { unique: true });
mapPoolServerSchema.index({ poolId: 1 });

export const MapPoolServerModel = defineModel(
	"MapPoolServer",
	mapPoolServerSchema
);
export type MapPoolServer = InferSchemaType<typeof mapPoolServerSchema>;
