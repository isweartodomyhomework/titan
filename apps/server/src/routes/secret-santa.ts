// Secret Santa. Mounted at /api/secret-santa by ./index.ts.
//
//   GET    /state                  public  the event and, signed in, your side of it
//   GET    /giftable               user    your copies that can go into a gift
//   PUT    /gift                   user    join: put a gift in, or swap the one in
//   DELETE /gift                   user    take the gift back (only while unmatched)
//   POST   /parcel/open            user    open your parcel (from opening day)
//   /admin/*                       staff   ./secret-santa/admin.ts
import type { SantaState } from "@hype/contracts/secret-santa";
import { pageQuerySchema, parsePage } from "@hype/db/lib/pagination";
import { Hono } from "hono";

import {
	type AppContext,
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { logEvent } from "../lib/request-log";
import { describe } from "../lib/route-meta";
import { openParcel } from "../services/secret-santa/delivery";
import { listGiftable } from "../services/secret-santa/gift-rules";
import { matchWaiting } from "../services/secret-santa/matching";
import { unwrapGift, wrapGift } from "../services/secret-santa/parcels";
import { requireEvent } from "../services/secret-santa/schedule";
import { buildState } from "../services/secret-santa/views";
import { santaAdminRoutes } from "./secret-santa/admin";
import { giftableSchema, giftBody, stateSchema } from "./secret-santa/schemas";
import { actorOf, TAGS } from "./secret-santa/shared";

/** The page state of the caller (null viewer when signed out). */
function stateFor(c: AppContext): Promise<SantaState> {
	const signedIn = c.get("user") && c.get("profile");
	return buildState(signedIn ? actorOf(c) : null, new Date());
}

const mutationLimit = rateLimit({
	key: "santa.mutate",
	max: 30,
	windowMs: 60_000,
});

export const secretSantaRoutes = new Hono<AppEnv>()
	.get(
		"/state",
		describe({
			response: stateSchema,
			summary: "Secret Santa: the event and your side of it",
			tags: TAGS,
		}),
		async (c) => c.json(await stateFor(c))
	)
	.get(
		"/giftable",
		describe({
			response: giftableSchema,
			summary: "Your inventory copies that can go into a gift",
			tags: TAGS,
		}),
		requireUser,
		validate("query", pageQuerySchema),
		async (c) => {
			const now = new Date();
			const event = await requireEvent(now);
			return c.json(
				await listGiftable(
					currentUser(c).id,
					event.minItemValueCents,
					parsePage(c.req.valid("query"))
				)
			);
		}
	)
	.put(
		"/gift",
		describe({
			errors: [
				{ code: "GIFT_CLOSED", status: 409 },
				{ code: "SANTA_BANNED", status: 403 },
				{ code: "ITEM_UNAVAILABLE", status: 409 },
				{ code: "FAVOURITE", status: 409 },
				{ code: "ITEM_NOT_GIFTABLE", status: 400 },
				{ code: "ITEM_BELOW_MINIMUM", status: 400 },
				{ code: "GIFT_SIZE", status: 400 },
			],
			response: stateSchema,
			summary:
				"Join Secret Santa by putting a gift in (the items leave your inventory into a parcel), or swap the gift already in",
			tags: TAGS,
		}),
		requireUser,
		mutationLimit,
		idempotent(),
		validate("json", giftBody),
		async (c) => {
			const now = new Date();
			const eventId = await wrapGift(actorOf(c), c.req.valid("json"), now);
			// Match right away when someone else is waiting. The minute job
			// catches anything this misses.
			try {
				await matchWaiting(eventId, now);
			} catch (error) {
				logEvent("warn", { action: "secret_santa.match_after_gift" }, error);
			}
			return c.json(await stateFor(c));
		}
	)
	.delete(
		"/gift",
		describe({
			errors: [
				{ code: "GIFT_CLOSED", status: 409 },
				{ code: "GIFT_MATCHED", status: 409 },
				{ code: "NO_GIFT", status: 404 },
			],
			response: stateSchema,
			summary: "Take your gift back and leave (only before it has a recipient)",
			tags: TAGS,
		}),
		requireUser,
		mutationLimit,
		idempotent(),
		async (c) => {
			await unwrapGift(actorOf(c), new Date());
			return c.json(await stateFor(c));
		}
	)
	.post(
		"/parcel/open",
		describe({
			errors: [
				{ code: "NOT_OPEN_YET", status: 409 },
				{ code: "NO_PARCEL", status: 404 },
			],
			response: stateSchema,
			summary: "Open your parcel: the items move to your inventory",
			tags: TAGS,
		}),
		requireUser,
		mutationLimit,
		idempotent(),
		async (c) => {
			await openParcel(actorOf(c), new Date());
			return c.json(await stateFor(c));
		}
	)
	.route("/admin", santaAdminRoutes);
