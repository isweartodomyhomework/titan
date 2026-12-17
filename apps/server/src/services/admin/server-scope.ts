// The website tools that act on one game server (console commands, registry,
// plugin token, game API trust, map pool assignment) follow the server limit
// of the actor's staff grant, like bans do (docs/game/STAFF-SYNC.md, ban-scope.ts).
// Staff with a grant for every server, or with no grant row, are not limited.
import { GameServerModel } from "@hype/db";
import {
	isAllServers,
	type ScopedServer,
	scopeCovers,
} from "@hype/db/lib/server-scope";

import { staffScopeOf } from "./ban-scope";
import { AdminError } from "./errors";
import type { StaffActor } from "./logs";

type Actor = Pick<StaffActor, "id" | "steamId">;

const outsideScope = () =>
	new AdminError(
		403,
		"OUTSIDE_STAFF_SCOPE",
		"Your staff role is limited to some servers: you can only do this on those"
	);

/**
 * Which servers the actor's grant covers: a test for one registry row, and
 * `all` when the grant is for every server.
 */
export async function staffServerScope(
	actor: Actor
): Promise<{ all: boolean; covers: (server: ScopedServer) => boolean }> {
	const mine = await staffScopeOf(actor);
	if (isAllServers(mine)) {
		return { all: true, covers: () => true };
	}
	return { all: false, covers: (server) => scopeCovers(mine, server) };
}

/** The ids of the registered servers the actor's grant covers; null = every server. */
export async function staffServerIds(actor: Actor): Promise<string[] | null> {
	const scope = await staffServerScope(actor);
	if (scope.all) {
		return null;
	}
	const nodes = await GameServerModel.find({}).select({ tags: 1 }).lean();
	return nodes.filter(scope.covers).map((node) => String(node._id));
}

/**
 * Refuse (403 `OUTSIDE_STAFF_SCOPE`) when one of these servers is outside the
 * actor's grant. An id that is not in the registry counts as outside, so the
 * answer never says whether a server exists.
 */
export async function assertServersWithinScope(
	actor: Actor,
	serverIds: readonly string[]
): Promise<void> {
	const scope = await staffServerScope(actor);
	if (scope.all || serverIds.length === 0) {
		return;
	}
	const wanted = [...new Set(serverIds.map(String))];
	const nodes = await GameServerModel.find({ _id: { $in: wanted } })
		.select({ tags: 1 })
		.lean();
	const covered = new Set(
		nodes.filter(scope.covers).map((node) => String(node._id))
	);
	if (wanted.some((id) => !covered.has(id))) {
		throw outsideScope();
	}
}

/** Refuse when the actor's grant is limited to some servers (tools with no single server). */
export async function assertEveryServerScope(actor: Actor): Promise<void> {
	if (!(await staffServerScope(actor)).all) {
		throw outsideScope();
	}
}
