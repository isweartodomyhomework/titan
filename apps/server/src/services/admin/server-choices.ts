// Server scope of admin grants and bans (docs/game/STAFF-SYNC.md): the
// choices of the web pickers (every listed registry server and its tags) and
// the wording of a scope in the staff audit log.
import type { StaffServerChoices } from "@hype/contracts/admin";
import { GameServerModel } from "@hype/db";
import {
	isAllServers,
	normalizeServers,
	SCOPE_TAG_PREFIX,
} from "@hype/db/lib/server-scope";

import { getServerViews, serverLabel } from "../servers/live";

/** Every listed server (live first, then by label) and the modes (registry tags). */
export async function listServerChoices(
	now = Date.now()
): Promise<StaffServerChoices> {
	const { views } = await getServerViews(now, false);
	const servers = views
		.map((v) => ({
			id: v.serverId,
			label: v.id,
			live: v.live,
			name: v.state?.hostname || v.alias || v.address,
			region: v.region,
			tags: [...v.tags].sort(),
		}))
		.sort(
			(a, b) =>
				Number(b.live) - Number(a.live) ||
				a.label.localeCompare(b.label, undefined, { numeric: true })
		);
	const counts = new Map<string, number>();
	for (const server of servers) {
		for (const tag of server.tags) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	const modes = [...counts.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([tag, count]) => ({
			count,
			id: `${SCOPE_TAG_PREFIX}${tag}`,
			label: tag,
		}));
	return { modes, servers };
}

/** "all servers" or "servers #12, #14 and mode mvm" (staff audit log wording). */
export async function scopeLabel(
	servers: readonly string[] | null | undefined
): Promise<string> {
	const scope = normalizeServers(servers);
	if (isAllServers(scope)) {
		return "all servers";
	}
	const ids = scope.filter((s) => !s.startsWith(SCOPE_TAG_PREFIX));
	const nodes = ids.length
		? await GameServerModel.find({ _id: { $in: ids } })
				.select({ legacyId: 1 })
				.lean()
		: [];
	const labels = new Map(nodes.map((n) => [String(n._id), serverLabel(n)]));
	const tags = scope
		.filter((s) => s.startsWith(SCOPE_TAG_PREFIX))
		.map((s) => s.slice(SCOPE_TAG_PREFIX.length));
	const parts: string[] = [];
	if (ids.length > 0) {
		const names = ids.map((id) => `#${labels.get(id) ?? id.slice(-4)}`);
		parts.push(
			`${ids.length === 1 ? "server" : "servers"} ${names.join(", ")}`
		);
	}
	if (tags.length > 0) {
		parts.push(`${tags.length === 1 ? "mode" : "modes"} ${tags.join(", ")}`);
	}
	return parts.join(" and ");
}
