// Work package: the medal collection (titantf/titan#769). Mounted at
// /api/medals by ./index.ts.
//
//   GET /progress   user  progress toward the family medals (contributor,
//                         donor, years, Smissmas, Secret Santa, challenges,
//                         contracts), the player's own
import { medalProgressSchema } from "@hype/contracts/medal-progress";
import { Hono } from "hono";

import {
	type AppEnv,
	currentProfile,
	currentUser,
	rateLimit,
	requireUser,
} from "../lib/http";
import { describe } from "../lib/route-meta";
import { medalProgress } from "../services/medals/progress";

// A handful of indexed reads per view, the collection page's only extra one.
const progressLimit = rateLimit({
	key: "medals.progress",
	max: 60,
	store: "memory",
	windowMs: 60_000,
});

export const medalsRoutes = new Hono<AppEnv>()
	/** GET /api/medals/progress → counts and years behind each family medal. */
	.get(
		"/progress",
		describe({
			response: medalProgressSchema,
			summary: "Your progress toward the family medals",
			tags: ["medals"],
		}),
		requireUser,
		progressLimit,
		async (c) => {
			const user = currentUser(c);
			const profile = currentProfile(c);
			const createdAt = user.createdAt ? new Date(user.createdAt) : null;
			return c.json(
				await medalProgress({
					createdAt,
					steamId: profile.steamId,
					userId: String(user.id),
				})
			);
		}
	);
