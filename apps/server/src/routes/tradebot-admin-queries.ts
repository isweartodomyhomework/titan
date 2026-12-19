// Query strings of the key payment console lists (/admin/commerce/key-payments):
// numbered pages, a search, filters and newest or oldest first.
import { z } from "zod";

const paging = {
	limit: z.coerce.number().int().min(1).max(100).optional(),
	page: z.coerce.number().int().min(1).optional(),
};

/** Every word must appear in the row's codes, SteamID or player's name. */
const q = z.string().trim().max(64).optional();

/** Newest first unless asked otherwise. */
const sort = z.enum(["newest", "oldest"]).optional();

export const adminOrdersQuery = z.object({
	...paging,
	q,
	sort,
	status: z
		.enum([
			"pending",
			"held",
			"accepted",
			"fulfilled",
			"expired",
			"cancelled",
			"failed",
		])
		.optional(),
	stuck: z
		.enum(["true", "false"])
		.transform((v) => v === "true")
		.optional(),
});

export const adminPaymentsQuery = z.object({
	...paging,
	q,
	/** flagged: refunded or reversed on Steam; clean: every other payment. */
	refund: z.enum(["flagged", "clean"]).optional(),
	sort,
	source: z.enum(["bot", "manual"]).optional(),
});
