// Gift Wrap (#1351): wrap one of your items into a present with a Gift Wrap
// from the shop, and unwrap a present you hold. Presents are sent and traded
// through the usual trade offers; the service decides everything.
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	giftWrapState,
	unwrapItem,
	wrapItem,
} from "../../services/inventory/gift-wrap";
import { idParam, itemActionLimit, me } from "./shared";

const giverView = z
	.object({
		avatar: z.string(),
		name: z.string(),
		nameColor: z.string(),
		steamId: z.string().nullable(),
	})
	.nullable();

const wrapView = z.object({
	at: z.string(),
	by: giverView,
	self: z.boolean(),
});

const stateView = z.object({
	blocked: z.string().nullable(),
	wrap: wrapView.nullable(),
	wraps: z.number(),
});

const resultView = z.object({ itemId: z.string(), message: z.string() });

const ERRORS = [{ code: "ITEM_NOT_FOUND", status: 404 }];

export const giftWrapRoutes = new Hono<AppEnv>()
	.get(
		"/items/:id/wrap",
		describe({
			errors: ERRORS,
			response: stateView,
			summary: "Whether one of your items can be wrapped, or the present it is",
			tags: ["inventory"],
		}),
		requireUser,
		validate("param", idParam),
		async (c) => {
			const user = c.get("user");
			return c.json(
				await giftWrapState(
					me(c),
					c.req.valid("param").id,
					user ? { id: user.id, role: user.role } : null
				)
			);
		}
	)
	.post(
		"/items/:id/wrap",
		describe({
			description:
				"Spends one of your Gift Wraps to turn this item into a present that you can send or trade. Equipped, favourited, untradable and already wrapped items are refused.",
			errors: [
				...ERRORS,
				{ code: "NOT_WRAPPABLE", status: 409 },
				{ code: "NO_GIFT_WRAP", status: 409 },
				{ code: "ITEM_GONE", status: 409 },
			],
			response: resultView,
			summary: "Wrap an item with a Gift Wrap",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		async (c) => c.json(await wrapItem(me(c), c.req.valid("param").id))
	)
	.post(
		"/items/:id/unwrap",
		describe({
			description:
				"Opens a present you hold. Wrapped by another player, the item then shows that they gave it to you.",
			errors: [...ERRORS, { code: "NOT_WRAPPED", status: 409 }],
			response: resultView,
			summary: "Unwrap a present",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		async (c) => c.json(await unwrapItem(me(c), c.req.valid("param").id))
	);
