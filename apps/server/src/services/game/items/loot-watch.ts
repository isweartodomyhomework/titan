// Loot watch (titantf/titan#850): a game server with players on it that sends
// no `economy.loot` at all has lost its drops. From 13 to 17 Dec 2026 the
// supply plugin was off on both servers and nothing told anyone: the servers
// looked healthy everywhere else. The hourly job `game-loot-watch` opens a
// `lootSilent` game alert (admin game-API page) and posts a job alert while a
// server is silent, and resolves the alert once loot flows again.
import {
	GameAlertModel,
	GameEventModel,
	GameServerModel,
	type mongoose,
} from "@hype/db";

type Id = mongoose.Types.ObjectId;

/** How far back the watch looks. */
export const LOOT_WATCH_WINDOW_MS = 3 * 60 * 60 * 1000;
/**
 * Play needed in the window before silence counts: a player flushes
 * `counters.delta` every 20 s, so 1080 batches are 6 player-hours. With the
 * death, supply-drop and timer rolls a server that busy drops many items an
 * hour; an empty or nearly empty server never alerts.
 */
export const LOOT_WATCH_MIN_BATCHES = 1080;
/** The plugin that rolls every in-game drop. */
export const SUPPLY_PLUGIN = "titan-supply.smx";

export interface LootWatchRow {
	alias: string;
	/** `counters.delta` batches in the window (about one per player per 20 s). */
	batches: number;
	loot: number;
	serverId: string;
	silent: boolean;
}

/** Silent: enough play in the window and not a single loot event. */
export const isLootSilent = (batches: number, loot: number): boolean =>
	batches >= LOOT_WATCH_MIN_BATCHES && loot === 0;

const countSince = (serverId: Id, type: string, since: Date) =>
	// Index { serverId, receivedAt }: only this server's rows of the window.
	GameEventModel.countDocuments({
		receivedAt: { $gte: since },
		serverId,
		type,
	});

/** Check every game-API server; open or resolve its `lootSilent` alert. */
export async function watchLoot(now = new Date()): Promise<LootWatchRow[]> {
	const since = new Date(now.getTime() - LOOT_WATCH_WINDOW_MS);
	const servers = await GameServerModel.find(
		{ apiKeyHash: { $gt: "" }, enabled: true },
		{ alias: 1 }
	).lean<{ _id: Id; alias?: string | null }[]>();
	const rows: LootWatchRow[] = [];
	for (const server of servers) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of servers, two counts each
		const [batches, loot] = await Promise.all([
			countSince(server._id, "counters.delta", since),
			countSince(server._id, "economy.loot", since),
		]);
		const silent = isLootSilent(batches, loot);
		const filter = {
			kind: "lootSilent" as const,
			resolvedAt: null,
			serverId: server._id,
		};
		if (silent) {
			await GameAlertModel.updateOne(
				filter,
				{
					$set: {
						data: {
							batches,
							since,
							windowHours: LOOT_WATCH_WINDOW_MS / 3_600_000,
						},
					},
					$setOnInsert: {
						message: `No loot for ${LOOT_WATCH_WINDOW_MS / 3_600_000} h while players were on: is ${SUPPLY_PLUGIN} loaded?`,
					},
				},
				{ upsert: true }
			);
		} else if (loot > 0) {
			await GameAlertModel.updateMany(filter, { $set: { resolvedAt: now } });
		}
		rows.push({
			alias: server.alias ?? "",
			batches,
			loot,
			serverId: String(server._id),
			silent,
		});
	}
	return rows;
}
