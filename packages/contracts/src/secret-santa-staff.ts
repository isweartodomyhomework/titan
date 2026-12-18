/**
 * Secret Santa staff tools (`/api/secret-santa/admin/*`): the response types
 * the staff panel of the event page reads. No imports beyond types.
 */
import type { SantaEventView, SantaScheduleKey } from "./secret-santa";

export interface SantaNumbers {
	/** Players whose gift has a recipient. */
	matched: number;
	/** Parcels opened or delivered. */
	opened: number;
	/** Parcels that went back to their giver. */
	returned: number;
	/** Players whose gift is in and waiting for a match. */
	waiting: number;
	/** Parcels sealed right now. */
	wrapped: number;
}

export interface SantaStaffOverview {
	/** Root can still change these times (they have not passed). */
	editable: SantaScheduleKey[];
	event: SantaEventView | null;
	numbers: SantaNumbers | null;
}
