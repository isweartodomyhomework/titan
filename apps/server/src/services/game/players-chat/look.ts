// players.look: the last look (worn cosmetics) per player and class, for the
// "Worn in game" card of their profile (services/worn-look reads it).
import { GamePlayerLookModel } from "@hype/db";
import { playersLook } from "@hype/game-contract";

import { registerEvent } from "../core/registry";

export function registerLook(): void {
	registerEvent(playersLook, async (ctx, payload, session) => {
		// Any token holder can start a session for anyone, so only official
		// servers say what a player wears (as for marriages).
		if (ctx.server.trust !== "official") {
			return { stored: false };
		}
		const steamId = ctx.steamId as string;
		const key = `looks.${payload.class}`;
		await GamePlayerLookModel.updateOne(
			{ steamId },
			{ $setOnInsert: { steamId, userId: ctx.userId } },
			{ session, upsert: true }
		);
		// Newest by occurredAt: an outage replay never puts an old look back.
		const res = await GamePlayerLookModel.updateOne(
			{
				$or: [
					{ [`${key}.at`]: { $exists: false } },
					{ [`${key}.at`]: { $lte: ctx.occurredAt } },
				],
				steamId,
			},
			{
				$set: {
					[key]: {
						at: ctx.occurredAt,
						items: payload.items,
						team: payload.team,
					},
				},
			},
			{ session }
		);
		return { stored: res.modifiedCount === 1 };
	});
}
