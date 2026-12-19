// Game read of the legend loot (#863), mounted by ./presentation-gamemodes.ts
// at /legend-loot behind the server token:
//
//   GET /legend-loot/:legendId    who got what when the legend fell (titan-legends
//                                 prints it in chat after the final blow)
//
// Behind the `legendsHunt` flag like the website's /api/legends routes: the
// loot exists only while the hunt runs, and the flag keeps the route out of
// the API reference until the hunt ships. A prefix of its own (not
// /legends/...) keeps the flag off the plugin's `GET /legends` poll.
import {
	LegendLootGameResponseSchema,
	ObjectIdString,
} from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import { requireFlag } from "../../../lib/flags";
import { HttpError, validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { gameLegendLoot } from "../../../services/legends/loot-read";
import { type GameEnv, perServerLimit } from "../auth";

export const legendLootGameRoutes = new Hono<GameEnv>()
	.use(requireFlag("legendsHunt"))
	.get(
		"/:legendId",
		describe({
			errors: [{ code: "LEGENDS_NOT_FOUND", status: 404 }],
			response: LegendLootGameResponseSchema,
			summary:
				"Who got what when a legend fell (empty while it stands), for the chat lines",
			tags: ["game"],
		}),
		perServerLimit("game.legends.loot", 60),
		validate("param", z.object({ legendId: ObjectIdString })),
		async (c) => {
			const loot = await gameLegendLoot(c.req.valid("param").legendId);
			if (!loot) {
				throw new HttpError(404, "LEGENDS_NOT_FOUND", "Unknown legend");
			}
			return c.json(loot);
		}
	);
