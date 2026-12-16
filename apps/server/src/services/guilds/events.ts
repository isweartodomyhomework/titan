// The guild log (issue #688): one `guild_events` row per thing that happened,
// written by the change itself in the same transaction (join, leave, kick,
// rank, hand-over, contract picked or finished, a member's rare drop), so the
// log is never made up afterwards. Disband removes every social row of the
// guild (`deleteGuildSocial`).
import {
	GUILD_DROP_HOWS,
	GUILD_DROP_MIN_QUALITY,
	type GuildDropHow,
	type GuildEventKind,
	type GuildJoinVia,
} from "@hype/contracts/guild-social";
import { type DropHow, qualityRankOf } from "@hype/contracts/item-history";
import {
	GuildEventModel,
	GuildInviteLinkModel,
	GuildMemberModel,
	mongoose,
} from "@hype/db";

type Id = string | mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

const toId = (id: Id): mongoose.Types.ObjectId =>
	new mongoose.Types.ObjectId(String(id));

export interface GuildEventInput {
	/** Who did it, when not the player (kick, rank, accepted request, invite). */
	byId?: Id | null;
	contract?: string;
	medal?: "bronze" | "silver" | "gold";
	/** The player the line is about. */
	userId?: Id;
	via?: GuildJoinVia;
}

/** Append one line to a guild's log (inside the caller's transaction). */
export async function logGuildEvent(
	guildId: Id,
	kind: GuildEventKind,
	input: GuildEventInput,
	session?: Session
): Promise<void> {
	await GuildEventModel.create(
		[
			{
				guildId: toId(guildId),
				kind,
				...(input.byId ? { byId: toId(input.byId) } : {}),
				...(input.contract ? { contract: input.contract } : {}),
				...(input.medal ? { medal: input.medal } : {}),
				...(input.userId ? { userId: toId(input.userId) } : {}),
				...(input.via ? { via: input.via } : {}),
			},
		],
		session ? { session } : {}
	);
}

/** An item a player got by luck or play, as the drops feed records it. */
export interface MemberDrop {
	itemId: Id;
	quality: string;
	userId: Id;
}

const isGuildDropHow = (how: DropHow): how is GuildDropHow =>
	(GUILD_DROP_HOWS as readonly string[]).includes(how);

/**
 * A line for each rare drop of a guild member (GUILD_DROP_MIN_QUALITY and
 * above, dropped or unboxed), in the grant's own transaction. Players in no
 * guild and everything less rare write nothing.
 */
export async function logMemberDrops(
	how: DropHow,
	drops: readonly MemberDrop[],
	session: Session
): Promise<void> {
	if (!isGuildDropHow(how)) {
		return;
	}
	const least = qualityRankOf(GUILD_DROP_MIN_QUALITY);
	const rare = drops.filter((d) => qualityRankOf(d.quality) >= least);
	if (rare.length === 0) {
		return;
	}
	const members = await GuildMemberModel.find(
		{ userId: { $in: [...new Set(rare.map((d) => String(d.userId)))] } },
		"guildId userId",
		{ session }
	).lean<
		{ guildId: mongoose.Types.ObjectId; userId: mongoose.Types.ObjectId }[]
	>();
	const guildOf = new Map(members.map((m) => [String(m.userId), m.guildId]));
	const rows = rare.flatMap((d) => {
		const guildId = guildOf.get(String(d.userId));
		return guildId
			? [
					{
						guildId,
						how,
						itemId: toId(d.itemId),
						kind: "drop" as const,
						userId: toId(d.userId),
					},
				]
			: [];
	});
	if (rows.length > 0) {
		await GuildEventModel.insertMany(rows, { session });
	}
}

/** How a player came in, for the joined line (see `addMember`). */
export interface JoinedVia {
	byId?: Id | null;
	via: GuildJoinVia;
}

/**
 * A player who may no longer invite (kicked, left, set back to member): the
 * links they made stop working with the change.
 */
export async function dropLinksOf(
	guildId: Id,
	userId: Id,
	session: Session
): Promise<void> {
	await GuildInviteLinkModel.deleteMany(
		{ byId: toId(userId), guildId: toId(guildId) },
		{ session }
	);
}

/** Disband: the log and the invite links go with the guild. */
export async function deleteGuildSocial(
	guildId: Id,
	session: Session
): Promise<void> {
	const id = toId(guildId);
	await GuildInviteLinkModel.deleteMany({ guildId: id }, { session });
	await GuildEventModel.deleteMany({ guildId: id }, { session });
}
