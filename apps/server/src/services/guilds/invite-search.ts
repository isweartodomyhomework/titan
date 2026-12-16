// GET /api/guilds/:tag/invite-search (officers, owner; issue #688): find a
// player to invite by name or SteamID, or, with an empty query, the people
// the officer follows. Each result says whether an invite can go out (free),
// one is already open, or the player is in a guild. Sending stays POST
// /:tag/invites with its anti-spam rules (./invites).
import type {
	GuildInviteCandidate,
	GuildInviteSearch,
} from "@hype/contracts/guild-social";
import {
	FollowModel,
	GuildMemberModel,
	GuildPendingModel,
	ProfileModel,
} from "@hype/db";
import { tryToSteamId64 } from "@hype/db/lib/steamid";
import { escapeRegex } from "@hype/db/lib/text";

import {
	type GuildActor,
	loadGuildByTag,
	type ObjectId,
	oid,
	openPending,
	requireRank,
} from "./guards";

/** Results per answer. */
const SEARCH_LIMIT = 8;
/** Followed players looked at for the empty query (newest follows first). */
const FOLLOWING_LIMIT = 40;
/** Shortest name query (same as the gift recipient search). */
const MIN_QUERY = 3;

interface ProfileLean {
	avatar?: string;
	name?: string;
	steamId: string;
	userId: ObjectId;
}

const PROFILE_FIELDS = "userId steamId name avatar";

async function profilesFor(
	actorId: string,
	q: string
): Promise<{ rows: ProfileLean[]; source: GuildInviteSearch["source"] }> {
	if (!q) {
		const follows = await FollowModel.find(
			{ followerId: oid(actorId) },
			"followeeId"
		)
			.sort({ createdAt: -1 })
			.limit(FOLLOWING_LIMIT)
			.lean<{ followeeId: ObjectId }[]>();
		const ids = follows.map((f) => f.followeeId);
		const rows =
			ids.length > 0
				? await ProfileModel.find(
						{ userId: { $in: ids } },
						PROFILE_FIELDS
					).lean<ProfileLean[]>()
				: [];
		const order = new Map(ids.map((id, i) => [String(id), i]));
		rows.sort(
			(a, b) =>
				(order.get(String(a.userId)) ?? 0) - (order.get(String(b.userId)) ?? 0)
		);
		return { rows, source: "following" };
	}
	const steamId = tryToSteamId64(q);
	if (!steamId && q.length < MIN_QUERY) {
		return { rows: [], source: "search" };
	}
	const rows = await ProfileModel.find(
		steamId ? { steamId } : { name: { $options: "i", $regex: escapeRegex(q) } },
		PROFILE_FIELDS
	)
		.sort({ lastSeenWebAt: -1 })
		.limit(SEARCH_LIMIT + 1)
		.lean<ProfileLean[]>();
	return { rows, source: "search" };
}

export async function searchGuildInvitees(
	actor: GuildActor,
	tag: string,
	query: string
): Promise<GuildInviteSearch> {
	const guild = await loadGuildByTag(tag);
	await requireRank(guild, actor.id, "invite");
	const { rows, source } = await profilesFor(actor.id, query.trim());
	const others = rows.filter((r) => String(r.userId) !== actor.id);
	const ids = others.map((r) => r.userId);
	const [members, invited] = await Promise.all([
		GuildMemberModel.find({ userId: { $in: ids } }, "userId").lean<
			{ userId: ObjectId }[]
		>(),
		GuildPendingModel.find(
			{
				guildId: guild._id,
				kind: "invite",
				userId: { $in: ids },
				...openPending(new Date()),
			},
			"userId"
		).lean<{ userId: ObjectId }[]>(),
	]);
	const inGuild = new Set(members.map((m) => String(m.userId)));
	const pending = new Set(invited.map((p) => String(p.userId)));
	const status = (id: string): GuildInviteCandidate["status"] => {
		if (inGuild.has(id)) {
			return "in_guild";
		}
		return pending.has(id) ? "invited" : "free";
	};
	const items = others
		.map((r) => ({
			avatar: r.avatar ?? "",
			name: r.name || r.steamId,
			status: status(String(r.userId)),
			steamId: r.steamId,
			userId: String(r.userId),
		}))
		// Following: the ones who can still be invited first.
		.sort((a, b) =>
			source === "following"
				? Number(a.status !== "free") - Number(b.status !== "free")
				: 0
		)
		.slice(0, source === "following" ? FOLLOWING_LIMIT : SEARCH_LIMIT);
	return { items, source };
}
