// GitHub REST API answers the Contributor sync keeps (apps/server/src/services/github).
//
// One row per page URL with its ETag: the next sync asks with If-None-Match,
// and a 304 reuses the stored page. With a token a 304 does not count against
// the rate limit, and without one the sync still makes only a few requests.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed } = Schema.Types;

const githubApiCacheSchema = new Schema(
	{
		/** The parsed JSON of the last 200 answer for this page. */
		body: { required: true, type: Mixed },
		etag: { type: String },
		fetchedAt: { required: true, type: Date },
		/** The next page (from the Link header), absent on the last page. */
		next: { type: String },
		/** Full API URL of the page, the key. */
		url: { required: true, type: String },
	},
	{ collection: "github_api_cache", versionKey: false }
);
githubApiCacheSchema.index({ url: 1 }, { unique: true });

export const GithubApiCacheModel = defineModel(
	"GithubApiCache",
	githubApiCacheSchema
);
export type GithubApiCache = InferSchemaType<typeof githubApiCacheSchema>;

/**
 * Deliveries of the GitHub webhook already taken (apps/server/src/routes/github.ts).
 * Two unique keys make a second insert fail, so the delivery is answered
 * without being acted on again: the X-GitHub-Delivery id (a redelivery) and
 * the sha256 of the body (a replay under a new id: GitHub signs the body
 * only, not that header). Rows leave after 7 days; a merge older than that is
 * refused by its date.
 */
const githubWebhookDeliverySchema = new Schema(
	{
		/** sha256 (hex) of the raw request body. */
		bodyHash: { required: true, type: String },
		deliveryId: { required: true, type: String },
		event: { required: true, type: String },
		receivedAt: { default: Date.now, required: true, type: Date },
	},
	{ collection: "github_webhook_deliveries", versionKey: false }
);
githubWebhookDeliverySchema.index({ deliveryId: 1 }, { unique: true });
githubWebhookDeliverySchema.index({ bodyHash: 1 }, { unique: true });
githubWebhookDeliverySchema.index(
	{ receivedAt: 1 },
	{ expireAfterSeconds: 7 * 24 * 3600 }
);

export const GithubWebhookDeliveryModel = defineModel(
	"GithubWebhookDelivery",
	githubWebhookDeliverySchema
);
