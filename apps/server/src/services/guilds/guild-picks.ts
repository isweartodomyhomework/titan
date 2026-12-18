// The running week's picked guild contracts of one player (#797). Members
// take a contract their guild picked without a board offer: the board is a
// small first-come stock shared by everyone, and most picks were never on it,
// so members could not take them and their guild's bar never moved. A pick
// taken this way leaves the board's stock alone for other players.
import { WEEK_MS, weekStart } from "@hype/contracts/guilds-week";
import {
	GuildContractWeekModel,
	GuildMemberModel,
	type mongoose,
} from "@hype/db";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export interface GuildPick {
	contractId: Id;
	/** When the week (and with it the pick) ends. */
	endsAt: Date;
}

/** The contracts the player's guild picked for the week of `at` (none outside a guild). */
export async function guildPicksOf(
	userId: Id,
	at: Date,
	session?: Session
): Promise<GuildPick[]> {
	const member = await GuildMemberModel.findOne(
		{ userId },
		{ guildId: 1 },
		{ session }
	).lean<{ guildId: Id }>();
	if (!member) {
		return [];
	}
	const start = weekStart(at.getTime());
	const week = await GuildContractWeekModel.findOne(
		{ guildId: member.guildId, weekStart: new Date(start) },
		{ picks: 1 },
		{ session }
	).lean<{ picks?: { contractId: Id }[] }>();
	const endsAt = new Date(start + WEEK_MS);
	return (week?.picks ?? []).map((p) => ({ contractId: p.contractId, endsAt }));
}

/** Whether the player's guild picked `contractId` for the week of `at`. */
export async function isGuildPick(
	userId: Id,
	contractId: string,
	at: Date,
	session?: Session
): Promise<boolean> {
	const picks = await guildPicksOf(userId, at, session);
	return picks.some((p) => String(p.contractId) === contractId);
}
