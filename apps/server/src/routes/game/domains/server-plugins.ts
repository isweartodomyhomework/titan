// Game domain router: the plugins of each game server (server-admin domain,
// titantf/titan#690; contract packages/game-contract/src/domains/server-plugins.ts).
// Mounted by ../index.ts at /api/game/v1 behind the Bearer server-token
// middleware; each server reads and writes only its own record.
//
//   POST /plugins/report   at every map start: what SourceMod loaded
//   GET  /plugins/wanted   the plugins staff switched off (ETag/304), with the
//                          server's template (services/servers/templates)
import {
	PluginReportBody,
	PluginReportResponse,
	PluginWantedResponse,
} from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	recordPluginReport,
	wantedPlugins,
} from "../../../services/servers/plugins";
import { type GameEnv, gameServer, perServerLimit } from "../auth";
import { jsonWithEtag } from "../etag";

export const serverPluginsGameRoutes = new Hono<GameEnv>()
	.post(
		"/plugins/report",
		describe({
			response: PluginReportResponse,
			summary: "Report the plugins SourceMod loaded on the calling server",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.report", 30),
		validate("json", PluginReportBody),
		async (c) => {
			const { plugins, template } = c.req.valid("json");
			await recordPluginReport(gameServer(c)._id, plugins, template);
			return c.json(PluginReportResponse.parse({ ok: true }));
		}
	)
	.get(
		"/plugins/wanted",
		describe({
			response: PluginWantedResponse,
			summary: "Plugins staff switched off on the calling server (ETag/304)",
			tags: ["game"],
		}),
		perServerLimit("game.plugins.wanted", 120),
		async (c) =>
			jsonWithEtag(
				c,
				PluginWantedResponse.parse(await wantedPlugins(gameServer(c)._id))
			)
	);
