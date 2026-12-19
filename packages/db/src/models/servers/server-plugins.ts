// The plugins of each game server (titantf/titan#690): what the server last
// reported loading, and the plugins staff switched off in the admin panel,
// which the server reads from the Game API and applies at the next map
// change. No user ids are kept here; who switched what is in the staff log.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../../lib/model";

const { ObjectId } = Schema.Types;

/** One plugin as the server reported it (`PluginReportEntry` of the game contract). */
const reportedPlugin = new Schema(
	{
		error: { default: "", type: String },
		file: { required: true, type: String },
		name: { default: "", type: String },
		status: {
			enum: ["running", "failed", "disabled"],
			required: true,
			type: String,
		},
		version: { default: "", type: String },
	},
	{ _id: false }
);

const serverPluginsSchema = new Schema(
	{
		/** Files (relative to `plugins/`) staff want off on this server. */
		off: { default: [], type: [String] },
		/** When `off` last changed. */
		offChangedAt: { default: null, type: Date },
		/** The last report, as sent; replaced by the next one. */
		plugins: { default: [], type: [reportedPlugin] },
		/** When the server last read `off`, and the revision it got. */
		readAt: { default: null, type: Date },
		readRevision: { default: null, type: Number },
		/** Null: the server has not reported yet. */
		reportedAt: { default: null, type: Date },
		/**
		 * The server template the server applied at the start of the reported
		 * map (titantf/titan#690); null when none or not said.
		 */
		reportedTemplateId: { default: null, type: ObjectId },
		reportedTemplateRevision: { default: null, type: Number },
		/** Goes up by one with every switch; 0 = never switched. */
		revision: { default: 0, min: 0, required: true, type: Number },
		serverId: { ref: "GameServer", required: true, type: ObjectId },
		/**
		 * Goes up by one when the server's template (or its plugin pack)
		 * changed; the server reads `revision + templateChanges`.
		 */
		templateChanges: { default: 0, min: 0, type: Number },
	},
	{ collection: "server_plugins", versionKey: false }
);
serverPluginsSchema.index({ serverId: 1 }, { unique: true });

export const ServerPluginsModel = defineModel(
	"ServerPlugins",
	serverPluginsSchema
);
export type ServerPlugins = InferSchemaType<typeof serverPluginsSchema>;
