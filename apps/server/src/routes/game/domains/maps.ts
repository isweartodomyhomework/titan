// Game domain router: maps (map database; docs/game/api/maps.md). Mounted by
// ../index.ts at /api/game/v1 behind the Bearer server-token middleware.
//
//   GET /maps/rating?map=&steamId=   may the rating menu open for this player (MapRatingStatus)
//   GET /maps/pool                   the calling server's rotation from the admin panel (ETag/304)
import {
	MapPoolResponse,
	MapRatingStatus,
	MapRatingStatusQuery,
} from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { ratingStatus } from "../../../services/maps/rating";
import { poolForServer } from "../../../services/servers/map-pools/game-read";
import { type GameEnv, gameServer, perServerLimit } from "../auth";
import { jsonWithEtag } from "../etag";

export const mapsGameRoutes = new Hono<GameEnv>()
	.get(
		"/maps/rating",
		describe({
			response: MapRatingStatus,
			summary: "May the map rating menu open for this player",
			tags: ["game"],
		}),
		perServerLimit("game.maps.rating", 600),
		validate("query", MapRatingStatusQuery),
		async (c) => {
			const { map, steamId } = c.req.valid("query");
			return c.json(MapRatingStatus.parse(await ratingStatus(map, steamId)));
		}
	)
	.get(
		"/maps/pool",
		describe({
			response: MapPoolResponse,
			summary: "Map rotation of the calling server (ETag/304)",
			tags: ["game"],
		}),
		perServerLimit("game.maps.pool", 120),
		async (c) =>
			jsonWithEtag(
				c,
				MapPoolResponse.parse(await poolForServer(gameServer(c)._id))
			)
	);
