// Work package: workshop — extra scheduled jobs owned by this package (append here).
import { listAcceptedWorkshopItems } from "../services/inventory/staff-items/workshop-backfill";
import { recountWorkshopSocial } from "../services/workshop/social-recount";
import { sweepUploads } from "../services/workshop/uploads";
import type { Job } from "./types";
import { defineJob } from "./types";

/**
 * Rebuilds workshop vote counters, the "Top" / "Best" sort keys, favourite
 * counts and collection scores from their source rows. Run once after the
 * deploy that adds votes and collections and after the legacy import
 * (POST /api/jobs/workshop-recount/run), then nightly to fix drift.
 * Pure recomputation → idempotent.
 */
const workshopRecount = defineJob({
	name: "workshop-recount",
	async run(ctx) {
		return await recountWorkshopSocial(ctx.signal);
	},
	schedule: "37 4 * * *", // daily 04:37 UTC
	timeoutMs: 30 * 60_000,
});

/**
 * Deletes Item Designer sounds nobody attached to a submission within 24
 * hours (bytes and record), and finishes removals a crash interrupted.
 * Deleting what is already gone is a no-op → idempotent.
 */
const workshopUploadSweep = defineJob({
	name: "workshop-upload-sweep",
	async run() {
		return await sweepUploads();
	},
	schedule: "17 * * * *", // hourly at :17 UTC
});

/**
 * Accepted workshop items always reach the shop (#1330): every accepted item
 * submission with no store item yet that can be sold as it is gets listed
 * (services/inventory/staff-items/workshop-backfill), with the same history
 * row an accept writes. On each deploy and hourly; a listed submission is
 * skipped, so a run with nothing to list is two small reads.
 */
const workshopShopListing = defineJob({
	name: "workshop-shop-listing",
	async run(ctx) {
		const counts = await listAcceptedWorkshopItems();
		if (counts?.listed) {
			ctx.log("listed accepted workshop items in the shop", { ...counts });
		}
		if (counts?.failed.length) {
			await ctx.alert(
				"listing-failed",
				"Accepted workshop items could not be listed in the shop: make them in the Item Editor.",
				{ submissionIds: counts.failed }
			);
		}
		return counts ?? { skipped: "no root or admin account" };
	},
	runOnStart: true,
	schedule: "23 * * * *", // hourly at :23 UTC
});

export const workshopJobs: Job[] = [
	workshopRecount,
	workshopUploadSweep,
	workshopShopListing,
];
