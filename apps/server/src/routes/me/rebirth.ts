// /api/me/rebirth: the signed-in player's rebirth (#675). Shape, rules and
// path are @hype/contracts/rebirth.
//
//   GET   /   status: level, next rebirth, what a confirm does, history   signed in
//   POST  /   body { from }: every rebirth the XP pays for                signed in
//
// Both act on the session's own account: no route takes a user id.
import {
	rebirthInputSchema,
	rebirthResultSchema,
	rebirthStatusSchema,
} from "@hype/contracts/rebirth-schema";
import { noQuerySchema } from "@hype/contracts/tf2-shared/query";
import { Hono } from "hono";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { confirmRebirth, rebirthStatus } from "../../services/rebirth/rebirth";

const MINUTE_MS = 60_000;
const tags = ["me"];

const readLimit = rateLimit({
	key: "me.rebirth.read",
	max: 120,
	store: "memory",
	windowMs: MINUTE_MS,
});
const writeLimit = rateLimit({
	key: "me.rebirth.write",
	max: 10,
	store: "mongo",
	windowMs: MINUTE_MS,
});

export const rebirthRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			description:
				"Level since the last rebirth, lifetime level, the next rebirth, what a confirm would do now (null while the level is too low), badges and the last confirms.",
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: rebirthStatusSchema,
			summary: "Your rebirth",
			tags,
		}),
		requireUser,
		readLimit,
		validate("query", noQuerySchema),
		async (c) => c.json(await rebirthStatus(currentUser(c).id))
	)
	.post(
		"/",
		describe({
			description:
				"Does every rebirth the XP since the last one pays for, in one step: the level starts over, career XP is boosted for good, and each rebirth gives one Legendary chest. Lifetime XP, items and currencies stay. `from` is the rebirth count the player saw; a repeat with the same `from` answers with the first result and changes nothing.",
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{ code: "PROFILE_NOT_FOUND", status: 404 },
				{ code: "LEVEL_TOO_LOW", status: 409 },
				{ code: "REBIRTH_CHANGED", status: 409 },
				{ code: "RATE_LIMITED", status: 429 },
			],
			response: rebirthResultSchema,
			summary: "Rebirth",
			tags,
		}),
		requireUser,
		writeLimit,
		idempotent({ required: false }),
		validate("json", rebirthInputSchema),
		async (c) =>
			c.json(await confirmRebirth(currentUser(c).id, c.req.valid("json").from))
	);
