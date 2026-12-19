// Game domain router: server templates (server-admin domain, titantf/titan#690;
// contract packages/game-contract/src/domains/server-templates.ts). Mounted by
// ../index.ts at /api/game/v1 behind the Bearer server-token middleware; each
// server reads only its own.
//
//   GET /configs/current?map=<map>   settings and plugins for this map (ETag/304)
import {
	ConfigsCurrentQuery,
	ConfigsCurrentResponse,
} from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { configsForServer } from "../../../services/servers/templates/game-read";
import { type GameEnv, gameServer, perServerLimit } from "../auth";
import { jsonWithEtag } from "../etag";

export const serverTemplatesGameRoutes = new Hono<GameEnv>().get(
	"/configs/current",
	describe({
		response: ConfigsCurrentResponse,
		summary:
			"Settings and plugins of the calling server for one map (ETag/304)",
		tags: ["game"],
	}),
	perServerLimit("game.configs.current", 120),
	validate("query", ConfigsCurrentQuery),
	async (c) =>
		jsonWithEtag(
			c,
			ConfigsCurrentResponse.parse(
				await configsForServer(gameServer(c)._id, c.req.valid("query").map)
			)
		)
);
