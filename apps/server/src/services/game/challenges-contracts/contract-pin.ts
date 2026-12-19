// Track (pin) a contract run: jobs, side and class contracts (#979). A quest
// pins its PlayerQuest (`quests.pin`); a contract pins its own run, so the
// tracked list and the in-game panel can show any open contract the player
// holds. Only a run of the player that is still open (running, or finished
// and waiting to be claimed) can be tracked.
import { ContractRunModel, type mongoose } from "@hype/db";

import type { EventCtx } from "../core/registry";

type Id = mongoose.Types.ObjectId;

/** Run statuses the hub shows as open: running (or late) and ready to claim. */
export const PINNABLE_RUN_STATUSES = ["active", "complete"] as const;

export async function pinContract(
	ctx: EventCtx,
	payload: { pinned: boolean; runId: string }
) {
	if (!ctx.userId) {
		return ctx.reject("PROFILE_NOT_FOUND");
	}
	const res = await ContractRunModel.updateOne(
		{
			_id: payload.runId,
			status: { $in: [...PINNABLE_RUN_STATUSES] },
			userId: ctx.userId as Id,
		},
		{ $set: { pinned: payload.pinned } },
		{ session: ctx.session }
	);
	if (res.matchedCount === 0) {
		return ctx.reject("NOT_FOUND", "Not one of your open contracts");
	}
	if (res.modifiedCount > 0 && ctx.steamId) {
		ctx.touch(ctx.steamId, "contracts");
	}
	return { pinned: payload.pinned, runId: payload.runId };
}
