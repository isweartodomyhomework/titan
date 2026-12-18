import type { PageResult } from "@hype/contracts/pagination";
import {
	defaultSantaSchedule,
	SANTA_SCHEDULE_KEYS,
	type SantaEventView,
	type SantaGiftableItem,
	type SantaState,
} from "@hype/contracts/secret-santa";
import type { SantaStaffOverview } from "@hype/contracts/secret-santa-staff";

/**
 * Layout-only samples for the Secret Santa skeletons (Skullet). Never shown:
 * they only give the loading skeleton the shape of the real page.
 */

const YEAR = 2026;

function page<T>(items: T[]): PageResult<T> {
	return { items, limit: 20, page: 1, pages: 1, total: items.length };
}

const GIFT_NAMES = [
	"Team Captain",
	"Mann Co. Supply Crate Key",
	"Strange Rocket Launcher",
	"Bill's Hat",
	"Professional Killstreak Kit",
	"Earbuds",
];

export const SAMPLE_GIFTABLE: PageResult<SantaGiftableItem> = page(
	GIFT_NAMES.map((name, n) => ({
		id: `sample-gift-${n}`,
		image: "",
		itemId: `sample-item-${n}`,
		name,
		quality: "unique",
		type: "cosmetic",
		valueCents: 25_000 + n * 3500,
	}))
);

const SAMPLE_EVENT: SantaEventView = {
	cancelReason: null,
	id: "sample-event",
	joinedCount: 184,
	minItemValueCents: 5000,
	schedule: defaultSantaSchedule(YEAR),
	stage: "join",
	year: YEAR,
};

/** A signed-in player who has not joined yet: the commonest first view. */
export const SAMPLE_SANTA_STATE: SantaState = {
	event: SAMPLE_EVENT,
	now: new Date(Date.UTC(YEAR, 11, 5, 12)).toISOString(),
	viewer: {
		entry: null,
		incoming: null,
		outgoing: null,
		recipient: null,
		staff: false,
	},
};

export const SAMPLE_OVERVIEW: SantaStaffOverview = {
	editable: [...SANTA_SCHEDULE_KEYS],
	event: SAMPLE_EVENT,
	numbers: {
		matched: 182,
		opened: 0,
		returned: 0,
		waiting: 2,
		wrapped: 184,
	},
};
