// The game side of map pools: what a server reads about its own rotation.
import { POOL_READ_MINUTES } from "@hype/contracts/staff-map-pools";
import { MapPoolModel, MapPoolServerModel, type mongoose } from "@hype/db";
import type { MapPoolResponse } from "@hype/game-contract";

import { clearCache } from "../../stats/cache";
import type { PoolDoc } from "../map-pools";
import { ROTATIONS_CACHE } from "../rotations";

type Id = mongoose.Types.ObjectId;

/** A little under the read interval, so every read of an idle server counts. */
const READ_WRITE_MS = POOL_READ_MINUTES * 60_000 - 30_000;

/** GET /api/game/v1/maps/pool: the rotation of one server; null = its own file. */
export async function poolForServer(
	serverId: Id,
	now = new Date()
): Promise<MapPoolResponse> {
	const link = await MapPoolServerModel.findOne({ serverId }).lean();
	const doc = link?.poolId
		? await MapPoolModel.findById(link.poolId).lean<PoolDoc>()
		: null;
	if (link) {
		await noteRead(link, doc, now);
	}
	return {
		pool: doc
			? {
					entries: doc.maps.map((entry) => ({
						group: entry.group || null,
						map: entry.map,
						offMissions: entry.offMissions,
					})),
					id: String(doc._id),
					maps: [...new Set(doc.maps.map((entry) => entry.map))],
					name: doc.name,
					offMissions: doc.maps.flatMap((entry) => entry.offMissions),
					revision: doc.revision,
				}
			: null,
	};
}

/** "Picked up" in the admin panel; one write per READ_WRITE_MS when nothing changed. */
async function noteRead(
	link: {
		_id: Id;
		readAt?: Date | null;
		readPoolId?: Id | null;
		readRevision?: number | null;
	},
	doc: PoolDoc | null,
	now: Date
) {
	const same =
		String(link.readPoolId ?? null) === String(doc?._id ?? null) &&
		(link.readRevision ?? null) === (doc?.revision ?? null);
	const age = now.getTime() - (link.readAt?.getTime() ?? 0);
	if (same && age < READ_WRITE_MS) {
		return;
	}
	await MapPoolServerModel.updateOne(
		{ _id: link._id },
		{
			$set: {
				readAt: now,
				readPoolId: doc?._id ?? null,
				readRevision: doc?.revision ?? null,
			},
		}
	);
	// The server now plays another pool: the site shows it at once.
	if (String(link.readPoolId ?? null) !== String(doc?._id ?? null)) {
		clearCache(ROTATIONS_CACHE);
	}
}
