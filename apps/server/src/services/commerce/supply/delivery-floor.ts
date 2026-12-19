// One-time data step: offers saved before the 1 day delivery floor (0 =
// instant, or a few hours) take 24 hours from now on. Orders already placed
// keep their delivery time. A marker in `data_migrations` makes a re-run a
// no-op; the job of the daily rotation runs it (jobs/supply-daily-drop.ts).
import { SUPPLY_MIN_DELIVERY_HOURS } from "@hype/contracts/supply-limits";
import { mongoose, SupplyOfferModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { isDuplicateKey } from "../errors";

export const DELIVERY_FLOOR_MIGRATION_ID = "supply-delivery-floor-24h";

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/** Set once this process saw the marker, so the job stops asking. */
let done = false;

/**
 * Raise every offer below 24 hours to 24. Returns how many changed, or null
 * when the step ran before (here or on another replica).
 */
export async function raiseDeliveryFloorOnce(): Promise<{
	changed: number;
} | null> {
	if (done) {
		return null;
	}
	try {
		const result = await withTransaction(async (session) => {
			if (
				await markers().findOne(
					{ _id: DELIVERY_FLOOR_MIGRATION_ID },
					{ session }
				)
			) {
				return null;
			}
			const update = await SupplyOfferModel.updateMany(
				{ deliveryHours: { $lt: SUPPLY_MIN_DELIVERY_HOURS } },
				{ $set: { deliveryHours: SUPPLY_MIN_DELIVERY_HOURS } },
				{ session }
			);
			await markers().insertOne(
				{
					_id: DELIVERY_FLOOR_MIGRATION_ID,
					at: new Date(),
					changed: update.modifiedCount,
				},
				{ session }
			);
			return { changed: update.modifiedCount };
		});
		done = true;
		return result;
	} catch (error) {
		// Another replica wrote the marker first.
		if (isDuplicateKey(error)) {
			done = true;
			return null;
		}
		throw error;
	}
}

/** Tests: forget that this process saw the marker. */
export function resetDeliveryFloorMemo() {
	done = false;
}
