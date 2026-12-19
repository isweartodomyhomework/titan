// The Play page's live feed (#892), for the "Live now" cards on titan.tf and
// in the launcher. Mounted at /api/play by ./index.ts.
//
//   GET /live      anyone   the awake legend, today's raid, the community goal (cached 15 s)
//   GET /live/me   user     the viewer's damage on that legend and points in that goal
//
// Contract: packages/contracts/src/play-live.ts. Each part is null while its
// event is not running (a flag that is off counts as not running).
import { playLiveMeSchema, playLiveSchema } from "@hype/contracts/play-live";
import { mongoose } from "@hype/db";
import { Hono } from "hono";

import {
	type AppEnv,
	cacheFor,
	currentProfile,
	currentUser,
	rateLimit,
	requireUser,
} from "../lib/http";
import { describe } from "../lib/route-meta";
import { playLive, playLiveMe } from "../services/play/live";

const TAGS = ["play"];

const meLimit = rateLimit({ key: "play.live.me", max: 60, windowMs: 60_000 });

export const playRoutes = new Hono<AppEnv>()
	.get(
		"/live",
		describe({
			response: playLiveSchema,
			summary:
				"What runs now: the awake legend, today's daily raid and the community goal",
			tags: TAGS,
		}),
		async (c) => {
			const feed = await playLive();
			cacheFor(c, 15, { staleWhileRevalidate: 15 });
			return c.json(feed);
		}
	)
	.get(
		"/live/me",
		describe({
			errors: [{ code: "PROFILE_NOT_FOUND", status: 404 }],
			response: playLiveMeSchema,
			summary:
				"Your part in what runs now: damage on the awake legend, points in the goal",
			tags: TAGS,
		}),
		requireUser,
		meLimit,
		async (c) => {
			const user = currentUser(c);
			const profile = currentProfile(c);
			return c.json(
				await playLiveMe({
					steamId: profile.steamId,
					userId: new mongoose.Types.ObjectId(String(user.id)),
				})
			);
		}
	);
