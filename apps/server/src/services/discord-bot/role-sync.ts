// Discord roles for linked players (level, Titan+, donor, season rank). The
// API works out which roles a member should have; the presence service, the
// only holder of the bot token, compares that with Discord and changes what
// differs (apps/discord-bot/src/role-sync.ts). Off until DISCORD_ROLE_RULES
// is set.
//
// A role is visible to the whole server and says "this member is that
// player", so only a member who turned sharing on (/sharing) gets one, never a
// private profile and never a banned player. Sharing off, an unlink or a ban
// takes the roles back.
import {
	AccountModel,
	DiscordRoleStateModel,
	DonationModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";

import { isPlusActive } from "../core/badges";
import { bannedAmong } from "../core/bans";
import { seasonLeaderboard } from "../progression/seasons/leaderboard";
import { latestSeason } from "../progression/seasons/seasons";
import { calculateLevel } from "../stats/formulas";
import { type RoleRules, wantedRoles } from "./community-settings";

/** Members one call hands out; the bot asks once a minute. */
export const ROLE_BATCH = 25;
const HOUR_MS = 60 * 60_000;
/** When a member is looked at again, by how the last look went. */
const AGAIN_MS = {
	/** Not in the server. */
	absent: 24 * HOUR_MS,
	/** Discord refused the change (the bot's role is too low, say). */
	failed: HOUR_MS,
	ok: 6 * HOUR_MS,
} as const;

export type RoleOutcome = keyof typeof AGAIN_MS;

export interface RoleWork {
	discordId: string;
	/** Every managed role the member should have; the bot drops the others. */
	roles: string[];
}

interface LinkRow {
	accountId: string;
	userId: mongoose.Types.ObjectId;
}

const SHARED_LINK = { providerId: "discord", shareRank: true } as const;

/** Linked members who share their rank and have no row yet. */
const newMembers = (limit: number) =>
	AccountModel.aggregate<{ accountId: string }>([
		{ $match: SHARED_LINK },
		{
			$lookup: {
				as: "state",
				foreignField: "discordId",
				from: DiscordRoleStateModel.collection.name,
				localField: "accountId",
			},
		},
		{ $match: { state: { $size: 0 } } },
		{ $limit: limit },
		{ $project: { accountId: 1 } },
	]);

async function seasonRanks(): Promise<Map<string, number>> {
	const season = await latestSeason();
	const board = season ? await seasonLeaderboard(season.number, null) : null;
	return new Map(
		(board?.items ?? []).map((row) => [row.player.steamId, row.rank])
	);
}

/** The roles each of `links` should have, by Discord id. */
async function rolesOf(
	rules: RoleRules,
	links: LinkRow[],
	now: Date
): Promise<Map<string, string[]>> {
	const userIds = links.map((l) => l.userId);
	const profiles = await ProfileModel.find({
		"settings.privateProfile": { $ne: true },
		userId: { $in: userIds },
	})
		.select({ plusUntil: 1, score: 1, steamId: 1, userId: 1 })
		.lean<
			{
				plusUntil?: Date | null;
				score?: number;
				steamId: string;
				userId: mongoose.Types.ObjectId;
			}[]
		>();
	const [banned, donors, ranks] = await Promise.all([
		bannedAmong(profiles, now),
		DonationModel.distinct("userId", {
			amountCents: { $gt: 0 },
			userId: { $in: userIds },
		}),
		rules.season.length > 0 ? seasonRanks() : new Map<string, number>(),
	]);
	const donated = new Set(donors.map(String));
	const byUser = new Map(
		profiles
			.filter((_, i) => !banned[i])
			.map((p) => [
				String(p.userId),
				wantedRoles(rules, {
					donor: donated.has(String(p.userId)),
					level: calculateLevel(p.score ?? 0),
					plus: isPlusActive(p.plusUntil, now),
					seasonRank: ranks.get(p.steamId) ?? null,
				}),
			])
	);
	return new Map(
		links.map((l) => [l.accountId, byUser.get(String(l.userId)) ?? []])
	);
}

/**
 * The members to look at now, longest due first, then newly linked ones. A
 * member stays due until the bot reports it, so a lost answer is asked again.
 */
export async function dueMembers(
	rules: RoleRules,
	now = new Date()
): Promise<RoleWork[]> {
	const due = await DiscordRoleStateModel.find({ nextAt: { $lte: now } })
		.sort({ nextAt: 1 })
		.limit(ROLE_BATCH)
		.select({ discordId: 1 })
		.lean();
	const ids = due.map((d) => d.discordId);
	if (ids.length < ROLE_BATCH) {
		const fresh = await newMembers(ROLE_BATCH - ids.length);
		// The row is there before any role is given, so there is always
		// something to take it back by.
		await Promise.all(
			fresh.map((f) =>
				DiscordRoleStateModel.updateOne(
					{ discordId: f.accountId },
					{ $setOnInsert: { nextAt: now } },
					{ upsert: true }
				)
			)
		);
		ids.push(...fresh.map((f) => f.accountId));
	}
	const links = await AccountModel.find({
		...SHARED_LINK,
		accountId: { $in: ids },
	})
		.select({ accountId: 1, userId: 1 })
		.lean<LinkRow[]>();
	const roles = await rolesOf(rules, links, now);
	return ids.map((discordId) => ({
		discordId,
		roles: roles.get(discordId) ?? [],
	}));
}

/**
 * The bot's report on one member. `held`: how many managed roles the member
 * has now. A member who no longer shares is forgotten once nothing is left,
 * and looked at again at once while something is.
 */
export async function recordRoleCheck(
	{
		discordId,
		held,
		outcome,
	}: { discordId: string; held: number; outcome: RoleOutcome },
	now = new Date()
): Promise<void> {
	const shared = await AccountModel.exists({
		...SHARED_LINK,
		accountId: discordId,
	});
	if (shared || outcome === "failed") {
		await DiscordRoleStateModel.updateOne(
			{ discordId },
			{ $set: { nextAt: new Date(now.getTime() + AGAIN_MS[outcome]) } }
		);
		return;
	}
	if (outcome === "absent" || held === 0) {
		await DiscordRoleStateModel.deleteOne({ discordId });
		return;
	}
	await DiscordRoleStateModel.updateOne(
		{ discordId },
		{ $set: { nextAt: now } }
	);
}

/** Look at this member on the next round: they unlinked or changed sharing. */
export async function checkRolesSoon(discordId: string): Promise<void> {
	await DiscordRoleStateModel.updateOne(
		{ discordId },
		{ $set: { nextAt: new Date(0) } }
	);
}
