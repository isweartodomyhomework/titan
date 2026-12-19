// The players the gift recipient box offers before anything is typed (#839).
import { FollowModel, ProfileModel } from "@hype/db";

import { bannedAmong } from "../core/bans";
import { ONLINE_WINDOW_MS } from "../social/directory";

/** At most this many suggestions. */
export const SUGGESTED_RECIPIENTS = 8;
/** Friends are looked for among this many of the newest follows. */
const FOLLOWS_READ = 500;

interface SuggestionProfile {
	avatar?: string | null;
	lastSeenWebAt?: Date | null;
	name?: string | null;
	steamId: string;
	userId: { toString: () => string };
}

const FIELDS = "userId steamId name avatar lastSeenWebAt";

const seenAt = (p: SuggestionProfile) => p.lastSeenWebAt?.getTime() ?? 0;

/**
 * Friends first (players the sender follows who follow them back), then the
 * players most recently on the site, each most recently seen first. Never the
 * sender, and never a banned player, who cannot receive gifts.
 */
export async function suggestRecipients(
	userId: string,
	limit = SUGGESTED_RECIPIENTS,
	now = new Date()
) {
	const follows = await FollowModel.find({ followerId: userId }, "followeeId")
		.sort({ createdAt: -1 })
		.limit(FOLLOWS_READ)
		.lean();
	const followees = follows.map((f) => f.followeeId);
	const back =
		followees.length > 0
			? await FollowModel.find(
					{ followeeId: userId, followerId: { $in: followees } },
					"followerId"
				).lean()
			: [];
	const [friends, recent] = await Promise.all([
		back.length > 0
			? ProfileModel.find(
					{ userId: { $in: back.map((f) => f.followerId) } },
					FIELDS
				).lean<SuggestionProfile[]>()
			: [],
		// Extra rows stand in for the sender and banned players.
		// The { lastSeenWebAt: -1, _id: -1 } index: no blocking sort.
		ProfileModel.find({ lastSeenWebAt: { $ne: null } }, FIELDS)
			.sort("-lastSeenWebAt -_id")
			.limit(limit * 2 + 1)
			.lean<SuggestionProfile[]>(),
	]);
	friends.sort((a, b) => seenAt(b) - seenAt(a));
	const seen = new Set([userId]);
	const picked: SuggestionProfile[] = [];
	for (const p of [...friends, ...recent]) {
		const id = String(p.userId);
		if (!seen.has(id)) {
			seen.add(id);
			picked.push(p);
		}
	}
	const banned = await bannedAmong(
		picked.map((p) => ({ steamId: p.steamId, userId: String(p.userId) })),
		now
	);
	return picked
		.filter((_, i) => !banned[i])
		.slice(0, limit)
		.map((p) => ({
			avatar: p.avatar ?? "",
			id: String(p.userId),
			name: p.name ?? "",
			online: now.getTime() - seenAt(p) < ONLINE_WINDOW_MS,
			steamId: p.steamId,
		}));
}
