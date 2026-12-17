// Guards on the server scope of a grant or a ban (docs/game/STAFF-SYNC.md):
// - a scope may only name servers and modes that exist, so a mistyped entry
//   is refused instead of stored as a grant or ban that applies nowhere;
// - staff whose own grant is limited to some servers may only ban inside it,
//   never on every server (which is also the website ban).
import { GameServerModel, mongoose, RoleGrantModel, UserModel } from "@hype/db";
import {
	ALL_SERVERS,
	isAllServers,
	normalizeServers,
	SCOPE_TAG_PREFIX,
	scopeCovers,
} from "@hype/db/lib/server-scope";

import { AdminError } from "./errors";
import type { StaffActor } from "./logs";

const isMode = (entry: string) => entry.startsWith(SCOPE_TAG_PREFIX);

/** Refuse a scope entry that is not a registered server or a mode in use. */
export async function assertScopeExists(
	servers: readonly string[] | null | undefined
): Promise<void> {
	const scope = normalizeServers(servers);
	if (isAllServers(scope)) {
		return;
	}
	const ids = scope.filter((entry) => !isMode(entry));
	const tags = scope
		.filter(isMode)
		.map((entry) => entry.slice(SCOPE_TAG_PREFIX.length));
	const [nodes, usedTags] = await Promise.all([
		ids.length > 0
			? GameServerModel.find({ _id: { $in: ids } })
					.select({ _id: 1 })
					.lean()
			: [],
		tags.length > 0
			? GameServerModel.distinct("tags", { tags: { $in: tags } })
			: [],
	]);
	const knownIds = new Set(nodes.map((node) => String(node._id)));
	const knownTags = new Set((usedTags as unknown[]).map(String));
	const unknown =
		ids.find((id) => !knownIds.has(id)) ??
		tags.find((tag) => !knownTags.has(tag));
	if (unknown !== undefined) {
		throw new AdminError(
			400,
			"UNKNOWN_SERVER",
			"A chosen server or mode does not exist"
		);
	}
}

/**
 * Where the actor's own staff grant applies: `["*"]` for every server (also
 * for staff without a grant row, whose rights come from the site role alone).
 */
export async function staffScopeOf(
	actor: Pick<StaffActor, "id" | "steamId">
): Promise<string[]> {
	let steamId = actor.steamId ?? null;
	if (!steamId && mongoose.isValidObjectId(actor.id)) {
		const user = await UserModel.findById(actor.id)
			.select({ steamId: 1 })
			.lean();
		steamId = (user?.steamId as string | null | undefined) ?? null;
	}
	if (!steamId) {
		return [ALL_SERVERS];
	}
	const grant = await RoleGrantModel.findOne({ steamId })
		.select({ servers: 1 })
		.lean();
	return normalizeServers(grant?.servers);
}

/**
 * Staff limited to some servers may only ban on servers their grant covers:
 * an entry of the grant itself, or a server that one of its entries covers.
 * A ban for every server (and so the website) needs a grant for every server.
 */
export async function assertBanWithinScope(
	actor: Pick<StaffActor, "id" | "steamId">,
	servers: readonly string[] | null | undefined
): Promise<void> {
	const mine = await staffScopeOf(actor);
	if (isAllServers(mine)) {
		return;
	}
	const refuse = () =>
		new AdminError(
			403,
			"OUTSIDE_STAFF_SCOPE",
			"Your staff role is limited to some servers: you can only ban on those"
		);
	const wanted = normalizeServers(servers);
	if (isAllServers(wanted)) {
		throw refuse();
	}
	const own = new Set(mine);
	const other = wanted.filter((entry) => !own.has(entry));
	if (other.some(isMode)) {
		throw refuse();
	}
	if (other.length === 0) {
		return;
	}
	const nodes = await GameServerModel.find({ _id: { $in: other } })
		.select({ tags: 1 })
		.lean();
	const covered = new Set(
		nodes
			.filter((node) => scopeCovers(mine, node))
			.map((node) => String(node._id))
	);
	if (other.some((id) => !covered.has(id))) {
		throw refuse();
	}
}
