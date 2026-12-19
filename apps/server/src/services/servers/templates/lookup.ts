// Reads of server templates the other server screens share (titantf/titan#690):
// the template of one server, and of every server, for the pool, plugin and
// config reads. Writes: ../templates.ts.
import type {
	ConfigPlugin,
	ConfigSetting,
} from "@hype/contracts/staff-server-configs";
import {
	type mongoose,
	ServerPluginsModel,
	ServerTemplateModel,
} from "@hype/db";
import type { TemplateRef } from "@hype/game-contract";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** A stored template. */
export interface TemplateDoc {
	_id: Id;
	description: string;
	name: string;
	packIds: Id[];
	plugins: ConfigPlugin[];
	poolId: Id | null;
	revision: number;
	serverIds: Id[];
	settings: ConfigSetting[];
	updatedAt: Date;
}

/** The template a server is on; null when none. */
export function templateOfServer(
	serverId: Id | string,
	session?: Session
): Promise<TemplateDoc | null> {
	return ServerTemplateModel.findOne({ serverIds: serverId })
		.session(session ?? null)
		.lean<TemplateDoc>()
		.exec();
}

/** Every template by the id of each of its servers. */
export async function templatesByServer(): Promise<Map<string, TemplateDoc>> {
	const docs = await ServerTemplateModel.find().lean<TemplateDoc[]>();
	const out = new Map<string, TemplateDoc>();
	for (const doc of docs) {
		for (const serverId of doc.serverIds) {
			out.set(String(serverId), doc);
		}
	}
	return out;
}

export const templateRef = (doc: TemplateDoc): TemplateRef => ({
	id: String(doc._id),
	name: doc.name,
	revision: doc.revision,
});

/**
 * Tell these servers their template changed: the revision of
 * GET /plugins/wanted goes up, so the server reads the new off list.
 */
export async function noteTemplateChange(
	serverIds: readonly (Id | string)[],
	session: Session
): Promise<void> {
	if (serverIds.length === 0) {
		return;
	}
	await ServerPluginsModel.bulkWrite(
		serverIds.map((serverId) => ({
			updateOne: {
				filter: { serverId },
				update: { $inc: { templateChanges: 1 } },
				upsert: true,
			},
		})),
		{ session }
	);
}
