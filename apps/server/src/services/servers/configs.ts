// Mode packs and server configs: the plugins and settings of all servers, of a
// mode pack and of one server, edited in the admin panel. Every save is a new
// revision with a stored version, so it can be undone. A server on a server
// template reads what holds on its map from GET /configs/current
// (./templates/game-read); the others keep their own files.
import {
	ALL_SERVERS_KEY,
	CONFIG_VERSIONS_KEPT,
	type ConfigContent,
	type ConfigKind,
	cleanPlugin,
	configProblem,
	packKey,
	packsClash,
	parseConfigKey,
	type ResolvedConfig,
	resolveConfig,
	type ServerConfig,
	type ServerConfigVersion,
	serverKey,
} from "@hype/contracts/staff-server-configs";
import {
	GameServerModel,
	mongoose,
	ServerConfigModel,
	ServerConfigVersionModel,
	ServerTemplateModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { badRequest, DomainError, HttpError, notFound } from "../../lib/errors";
import { describeConfigChange } from "./configs/changes";
import {
	type ConfigDoc,
	changedError,
	configGone,
	contentOf,
	EMPTY,
	getConfig,
	type LogSave,
	listServers,
	PACK_IN_USE,
	PACK_NAME_TAKEN,
	PACKS_CLASH,
	targetOf,
	toConfig,
} from "./configs/shared";
import { connectTarget } from "./format";
import { type TemplateDoc, templateOfServer } from "./templates/lookup";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** The content as stored, or 400 in words staff can act on. */
function checked(content: ConfigContent, kind: ConfigKind): ConfigContent {
	const plugins = (list: ConfigContent["plugins"]) =>
		list.map(({ name, on }) => ({ name: cleanPlugin(name), on }));
	const clean: ConfigContent = {
		...content,
		maps: content.maps.map((entry) => ({
			...entry,
			plugins: plugins(entry.plugins),
		})),
		name: kind === "pack" ? content.name : "",
		plugins: plugins(content.plugins),
	};
	const problem = configProblem(clean, kind);
	if (problem) {
		throw badRequest(problem);
	}
	return clean;
}

async function duplicateAs409<T>(name: string, save: () => Promise<T>) {
	try {
		return await save();
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		// Not the name: two people saved the first version of one config.
		const taken = name
			? await ServerConfigModel.exists({ kind: "pack", name }).collation({
					locale: "en",
					strength: 2,
				})
			: null;
		if (!taken) {
			throw changedError();
		}
		// biome-ignore lint/style/useErrorCause: `cause` is the 5th constructor argument
		throw new DomainError(
			409,
			PACK_NAME_TAKEN.code,
			`There is already a pack named ${name}`,
			undefined,
			{ cause: error }
		);
	}
}

/** Store the saved state as a version and drop the oldest ones over the limit. */
async function keepVersion(doc: ConfigDoc, change: string, session: Session) {
	await ServerConfigVersionModel.create(
		[
			{
				...contentOf(doc),
				change: change.slice(0, 500),
				configKey: doc.key,
				revision: doc.revision,
			},
		],
		{ session }
	);
	await ServerConfigVersionModel.deleteMany(
		{
			configKey: doc.key,
			revision: { $lte: doc.revision - CONFIG_VERSIONS_KEPT },
		},
		{ session }
	);
}

/**
 * Refuse a pack that shares a map entry with another pack of one of its
 * servers. The other packs are written too, so two saves at once cannot both
 * pass: the second one runs again and sees the first.
 */
async function refuseClash(
	pack: { _id: Id; matches: readonly string[]; name: string },
	serverIds: readonly Id[],
	session: Session
) {
	const others = { _id: { $ne: pack._id }, kind: "pack" as const };
	await ServerConfigModel.updateMany(
		others,
		{ $inc: { packChecks: 1 } },
		{ session, timestamps: false }
	);
	if (serverIds.length === 0) {
		return;
	}
	const rivals = await ServerConfigModel.find({
		...others,
		serverIds: { $in: serverIds },
	})
		.select("name matches")
		.session(session)
		.lean();
	for (const rival of rivals) {
		const match = packsClash(rival, pack);
		if (match) {
			throw new HttpError(
				409,
				PACKS_CLASH.code,
				`${pack.name} and ${rival.name} are both for ${match} on the same server`
			);
		}
	}
}

export function createPack(
	input: ConfigContent,
	log: LogSave
): Promise<ServerConfig> {
	const content = checked(input, "pack");
	return duplicateAs409(input.name, async () => {
		const doc = await withTransaction(async (session) => {
			const _id = new mongoose.Types.ObjectId();
			const [created] = await ServerConfigModel.create(
				[{ ...content, _id, key: packKey(String(_id)), kind: "pack" }],
				{ session }
			);
			const saved = (
				created as NonNullable<typeof created>
			).toObject<ConfigDoc>();
			await keepVersion(saved, "created the pack", session);
			await log(`created mode pack ${saved.name} (${saved.key})`, session);
			return saved;
		});
		return toConfig(doc, doc.name);
	});
}

/** How the staff log names a config. */
const logName = (kind: ConfigKind, name: string) =>
	({
		all: "the config of all servers",
		pack: `mode pack ${name}`,
		server: `the config of server ${name}`,
	})[kind];

/**
 * Save `next` over revision `revision` (0 = the first save). A config somebody
 * else saved in between answers 409. `undoOf` is the version a restore goes
 * back to.
 */
export async function saveConfig(
	key: string,
	revision: number,
	next: Partial<ConfigContent>,
	log: LogSave,
	undoOf?: number
): Promise<ServerConfig> {
	const target = await targetOf(key);
	await duplicateAs409(next.name ?? "", () =>
		withTransaction((session) =>
			saveInSession(
				{ key, kind: target.kind, name: target.name ?? null },
				{ log, next, revision, undoOf },
				session
			)
		)
	);
	return getConfig(key);
}

interface SaveRequest {
	log: LogSave;
	next: Partial<ConfigContent>;
	revision: number;
	undoOf?: number;
}

/** Store `content` as the next revision; undefined when somebody saved first. */
async function writeRevision(
	key: string,
	kind: ConfigKind,
	before: ConfigDoc | null,
	content: ConfigContent,
	session: Session
): Promise<ConfigDoc | undefined> {
	if (before) {
		const after = await ServerConfigModel.findOneAndUpdate(
			{ key, revision: before.revision },
			{ $inc: { revision: 1 }, $set: content },
			{ returnDocument: "after", session }
		).lean<ConfigDoc>();
		return after ?? undefined;
	}
	const [created] = await ServerConfigModel.create(
		[{ ...content, key, kind }],
		{ session }
	);
	return created?.toObject<ConfigDoc>();
}

async function saveInSession(
	target: { key: string; kind: ConfigKind; name: string | null },
	{ log, next, revision, undoOf }: SaveRequest,
	session: Session
): Promise<void> {
	const { key, kind } = target;
	const before = await ServerConfigModel.findOne({ key })
		.session(session)
		.lean<ConfigDoc>();
	if (kind === "pack" && !before) {
		throw configGone();
	}
	if ((before?.revision ?? 0) !== revision) {
		throw changedError();
	}
	const old = before ? contentOf(before) : EMPTY;
	const content = checked({ ...old, ...next }, kind);
	const change = describeConfigChange(old, content);
	if (!change) {
		return;
	}
	if (before && kind === "pack" && next.matches) {
		await refuseClash(
			{ ...content, _id: before._id },
			before.serverIds,
			session
		);
	}
	const after = await writeRevision(key, kind, before, content, session);
	if (!after) {
		throw changedError();
	}
	const text = undoOf ? `went back to version ${undoOf}: ${change}` : change;
	await keepVersion(after, text, session);
	await log(
		`edited ${logName(kind, target.name ?? old.name)} (${key}): ${text}`,
		session
	);
}

export async function listVersions(
	key: string
): Promise<ServerConfigVersion[]> {
	await getConfig(key);
	const rows = await ServerConfigVersionModel.find({ configKey: key })
		.select("change createdAt revision")
		.sort({ revision: -1 })
		.limit(CONFIG_VERSIONS_KEPT)
		.lean();
	return rows.map(({ change, createdAt, revision }) => ({
		change,
		createdAt: createdAt?.toISOString() ?? null,
		revision,
	}));
}

/** Make an older version the current one, as a new revision. */
export async function restoreVersion(
	key: string,
	revision: number,
	version: number,
	log: LogSave
): Promise<ServerConfig> {
	const old = await ServerConfigVersionModel.findOne({
		configKey: key,
		revision: version,
	}).lean<ConfigContent>();
	if (!old) {
		await targetOf(key);
		throw notFound("This version is no longer kept");
	}
	return saveConfig(key, revision, contentOf(old), log, version);
}

export function deletePack(key: string, log: LogSave): Promise<void> {
	if (parseConfigKey(key)?.kind !== "pack") {
		throw badRequest("Only a mode pack can be deleted");
	}
	return withTransaction(async (session) => {
		const doc = await ServerConfigModel.findOne({ key })
			.session(session)
			.lean<ConfigDoc>();
		if (!doc) {
			throw configGone();
		}
		const inUse = await GameServerModel.countDocuments({
			_id: { $in: doc.serverIds },
		}).session(session);
		if (inUse > 0) {
			throw new HttpError(
				409,
				PACK_IN_USE.code,
				"A server still uses this pack. Take it off the server first."
			);
		}
		const template = await ServerTemplateModel.exists({
			packIds: doc._id,
		}).session(session);
		if (template) {
			throw new HttpError(
				409,
				PACK_IN_USE.code,
				"A server template uses this pack. Take it off the template first."
			);
		}
		await ServerConfigModel.deleteOne({ key }, { session });
		await ServerConfigVersionModel.deleteMany({ configKey: key }, { session });
		await log(`deleted mode pack ${doc.name} (${key})`, session);
	});
}

/** The servers that use this pack, as a whole list. A server can have many. */
export async function setPackServers(
	key: string,
	serverIds: readonly string[],
	log: LogSave
): Promise<ServerConfig> {
	if (parseConfigKey(key)?.kind !== "pack") {
		throw badRequest("Only a mode pack is put on servers");
	}
	const wanted = [...new Set(serverIds)];
	const addressOf = new Map(
		(await listServers()).map((s) => [String(s._id), connectTarget(s)])
	);
	if (wanted.some((server) => !addressOf.has(server))) {
		throw badRequest("One of these servers is no longer in the registry");
	}
	await withTransaction(async (session) => {
		const pack = await ServerConfigModel.findOne({ key })
			.session(session)
			.lean<ConfigDoc>();
		if (!pack) {
			throw configGone();
		}
		const had = pack.serverIds.map(String);
		const on = wanted.filter((server) => !had.includes(server));
		const off = had.filter((server) => !wanted.includes(server));
		if (on.length + off.length === 0) {
			return;
		}
		const ids = wanted.map((id) => new mongoose.Types.ObjectId(id));
		await refuseClash(pack, ids, session);
		await ServerConfigModel.updateOne(
			{ key },
			{ $set: { serverIds: ids } },
			{ session }
		);
		const named = (list: string[]) =>
			list.map((id) => addressOf.get(id) ?? id).join(", ");
		const changes = [
			on.length > 0 ? `now used by ${named(on)}` : "",
			off.length > 0 ? `no longer used by ${named(off)}` : "",
		].filter(Boolean);
		await log(
			`mode pack ${pack.name} (${key}): ${changes.join("; ")}`,
			session
		);
	});
	return getConfig(key);
}

/** What a server would run on a map, and where each value comes from. */
export async function configResult(
	serverId: string,
	map: string
): Promise<ResolvedConfig> {
	await targetOf(serverKey(serverId));
	return configFor(serverId, map, await templateOfServer(serverId));
}

/**
 * The levels of a server on a map: all servers, its template, the mode packs
 * (its template's when it has one, else its own), the server, the map.
 */
export async function configFor(
	serverId: Id | string,
	map: string,
	template: TemplateDoc | null
): Promise<ResolvedConfig> {
	const key = serverKey(String(serverId));
	const docs = await ServerConfigModel.find({
		$or: [
			{ key: { $in: [ALL_SERVERS_KEY, key] } },
			template
				? { _id: { $in: template.packIds }, kind: "pack" }
				: { serverIds: serverId },
		],
	})
		.sort({ key: 1 })
		.lean<ConfigDoc[]>();
	return resolveConfig({
		all: docs.find((doc) => doc.kind === "all") ?? null,
		map,
		packs: docs.filter((doc) => doc.kind === "pack"),
		server: docs.find((doc) => doc.kind === "server") ?? null,
		template: template
			? {
					id: String(template._id),
					name: template.name,
					plugins: template.plugins,
					settings: template.settings,
				}
			: null,
	});
}
