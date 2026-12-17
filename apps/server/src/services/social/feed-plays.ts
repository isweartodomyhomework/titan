// What the For You feed knows about where the viewer plays: the servers they
// joined lately or saved as favourites, every server of the same modes, and
// the names those servers go by (a daily raid is for the servers named after
// its mode, as in services/servers/live).
import {
	FavoriteServerModel,
	GameServerModel,
	type mongoose,
	ProfileModel,
	ServerConnectModel,
} from "@hype/db";

type ObjectIdT = mongoose.Types.ObjectId;

const DAY_MS = 86_400_000;
/** Joins that count as "plays there". */
const MY_JOINS_DAYS = 30;
const MY_JOINS_MAX = 200;
const MY_SERVERS_MAX = 10;
const FAVOURITES_MAX = 20;
const SAME_MODE_MAX = 100;
/** How lately someone else must have played there too. */
const THEIR_JOINS_DAYS = 14;
/** Server tags that say something else than the mode. */
const NOT_A_MODE = ["new", "highperformance"];

export interface Plays {
	/** Names of the servers the viewer joined, lower case. */
	names: string[];
	serverIds: ObjectIdT[];
}

const daysAgo = (days: number, now: Date) =>
	new Date(now.getTime() - days * DAY_MS);

export async function playsOf(userId: ObjectIdT, now: Date): Promise<Plays> {
	const profile = await ProfileModel.findOne({ userId }, "steamId").lean<{
		steamId?: string;
	}>();
	const [joins, favourites] = await Promise.all([
		profile?.steamId
			? ServerConnectModel.find(
					{
						createdAt: { $gte: daysAgo(MY_JOINS_DAYS, now) },
						steamId: profile.steamId,
					},
					"server serverId"
				)
					.sort({ createdAt: -1 })
					.limit(MY_JOINS_MAX)
					.lean<{ server?: string; serverId?: ObjectIdT | null }[]>()
			: [],
		FavoriteServerModel.find({ userId }, "serverId")
			.limit(FAVOURITES_MAX)
			.lean<{ serverId: ObjectIdT }[]>(),
	]);
	const visits = new Map<string, { id: ObjectIdT; n: number }>();
	for (const { serverId } of joins) {
		if (serverId) {
			const key = String(serverId);
			visits.set(key, { id: serverId, n: (visits.get(key)?.n ?? 0) + 1 });
		}
	}
	const mine = [
		...[...visits.values()]
			.sort((a, b) => b.n - a.n)
			.slice(0, MY_SERVERS_MAX)
			.map((visit) => visit.id),
		...favourites.map((row) => row.serverId),
	];
	const names = [
		...new Set(joins.map((join) => (join.server ?? "").toLowerCase())),
	].filter(Boolean);
	return { names, serverIds: [...mine, ...(await sameMode(mine))] };
}

/** Servers staff tagged with a mode of one of `serverIds`. */
async function sameMode(serverIds: ObjectIdT[]): Promise<ObjectIdT[]> {
	if (serverIds.length === 0) {
		return [];
	}
	const tags: string[] = await GameServerModel.distinct("tags", {
		_id: { $in: serverIds },
	});
	const modes = tags.filter((tag) => !NOT_A_MODE.includes(tag));
	if (modes.length === 0) {
		return [];
	}
	const rows = await GameServerModel.find(
		{ _id: { $nin: serverIds }, enabled: { $ne: false }, tags: { $in: modes } },
		"_id"
	)
		.limit(SAME_MODE_MAX)
		.lean<{ _id: ObjectIdT }[]>();
	return rows.map((row) => row._id);
}

/** Which of `steamIds` played on one of `serverIds` lately. */
export async function playedOn(
	serverIds: ObjectIdT[],
	steamIds: string[],
	now: Date
): Promise<Set<string>> {
	if (serverIds.length === 0 || steamIds.length === 0) {
		return new Set();
	}
	return new Set(
		await ServerConnectModel.distinct("steamId", {
			createdAt: { $gte: daysAgo(THEIR_JOINS_DAYS, now) },
			serverId: { $in: serverIds },
			steamId: { $in: steamIds },
		})
	);
}

/** Is a daily raid of this mode for a server the viewer plays on? */
export function raidIsTheirs(gamemode: unknown, names: string[]): boolean {
	if (typeof gamemode !== "string" || gamemode === "") {
		return false;
	}
	const escaped = gamemode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const named = new RegExp(`\\b${escaped}\\b`, "i");
	return names.some((name) => named.test(name));
}
