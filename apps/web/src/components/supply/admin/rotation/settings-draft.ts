// The rotation settings form's state and its translation to the API body.
// Pure, unit-tested in settings-draft.test.ts. Prices are typed as credits
// ("49.99") and sent as cents; a blank gem floor sells the rarity for
// credits. The contract schema has the last word.
import { dollarsToCents } from "@hype/contracts/money";
import {
	SUPPLY_DROP_QUALITIES,
	type SupplyDropQuality,
	type SupplyDropSettings,
	supplyDropSettingsSchema,
} from "@hype/contracts/supply-drop";
import { formatCreditsFull } from "@/lib/format";

/** Fields of the form that hold credits (typed as dollars, sent as cents). */
const MONEY = new Set(["floorPrice", "maxItemPrice"]);

export interface RarityDraft {
	deliveryDays: string;
	floorPrice: string;
	/** Whole gems; blank = the rarity sells for credits. */
	gemFloor: string;
	stock: string;
	weight: string;
}

export interface DealsDraft {
	deliveryDays: string;
	enabled: boolean;
	highTierDeliveryDays: string;
	maxCount: string;
	maxDiscount: string;
	maxItemPrice: string;
	maxStock: string;
	minCount: string;
	minDiscount: string;
	minStock: string;
	perPlayerLimit: string;
	topPercent: string;
}

export interface SettingsDraft {
	deals: DealsDraft;
	enabled: boolean;
	markupPercent: string;
	maxCount: string;
	minCount: string;
	perPlayerLimit: string;
	rarities: Record<SupplyDropQuality, RarityDraft>;
}

/** Field errors by path ("minCount", "deals.minStock", "rarities.Rare.weight"). */
export type SettingsErrors = Record<string, string>;

const credits = (cents: number): string => (cents / 100).toFixed(2);

/** The form as it opens, from the saved settings. */
export function settingsDraftOf(s: SupplyDropSettings): SettingsDraft {
	const d = s.deals;
	return {
		deals: {
			deliveryDays: String(d.deliveryDays),
			enabled: d.enabled,
			highTierDeliveryDays: String(d.highTierDeliveryDays),
			maxCount: String(d.maxCount),
			maxDiscount: String(d.maxDiscount),
			maxItemPrice: credits(d.maxItemPrice),
			maxStock: String(d.maxStock),
			minCount: String(d.minCount),
			minDiscount: String(d.minDiscount),
			minStock: String(d.minStock),
			perPlayerLimit: String(d.perPlayerLimit),
			topPercent: String(d.topPercent),
		},
		enabled: s.enabled,
		markupPercent: String(s.markupPercent),
		maxCount: String(s.maxCount),
		minCount: String(s.minCount),
		perPlayerLimit: String(s.perPlayerLimit),
		rarities: Object.fromEntries(
			SUPPLY_DROP_QUALITIES.map((q) => {
				const r = s.rarities[q];
				return [
					q,
					{
						deliveryDays: String(r.deliveryDays),
						floorPrice: credits(r.floorPrice),
						gemFloor: r.gemFloor === null ? "" : String(r.gemFloor),
						stock: String(r.stock),
						weight: String(r.weight),
					},
				];
			})
		) as Record<SupplyDropQuality, RarityDraft>,
	};
}

const WHOLE = /^\d+$/;

/** Reads typed fields, collecting an error per field that is not a number. */
function reader(errors: SettingsErrors) {
	return {
		money(path: string, value: string): number {
			const cents = dollarsToCents(value.trim());
			if (cents === null) {
				errors[path] = "Enter credits above zero, like 49.99.";
				return 0;
			}
			return cents;
		},
		whole(path: string, value: string): number {
			if (!WHOLE.test(value.trim())) {
				errors[path] = "Enter a whole number.";
				return 0;
			}
			return Number(value.trim());
		},
	};
}

interface Issue {
	code: string;
	maximum?: unknown;
	message: string;
	minimum?: unknown;
	path: readonly PropertyKey[];
}

/** The schema's message, with its bound in the field's own unit. */
function issueText(issue: Issue, money: boolean): string {
	const bound = (n: unknown) =>
		money ? formatCreditsFull(Number(n)) : String(Number(n));
	if (issue.code === "too_small" && issue.minimum !== undefined) {
		return `Enter ${bound(issue.minimum)} or more.`;
	}
	if (issue.code === "too_big" && issue.maximum !== undefined) {
		return `Enter ${bound(issue.maximum)} or less.`;
	}
	return issue.message;
}

/**
 * The PUT body, or the errors by field path. Typing errors come first; the
 * contract schema then checks ranges and that each minimum is not above its
 * maximum.
 */
export function readSettings(
	draft: SettingsDraft
):
	| { errors: SettingsErrors; settings: null }
	| { errors: null; settings: SupplyDropSettings } {
	const errors: SettingsErrors = {};
	const read = reader(errors);
	const d = draft.deals;
	const body: SupplyDropSettings = {
		deals: {
			deliveryDays: read.whole("deals.deliveryDays", d.deliveryDays),
			enabled: d.enabled,
			highTierDeliveryDays: read.whole(
				"deals.highTierDeliveryDays",
				d.highTierDeliveryDays
			),
			maxCount: read.whole("deals.maxCount", d.maxCount),
			maxDiscount: read.whole("deals.maxDiscount", d.maxDiscount),
			maxItemPrice: read.money("deals.maxItemPrice", d.maxItemPrice),
			maxStock: read.whole("deals.maxStock", d.maxStock),
			minCount: read.whole("deals.minCount", d.minCount),
			minDiscount: read.whole("deals.minDiscount", d.minDiscount),
			minStock: read.whole("deals.minStock", d.minStock),
			perPlayerLimit: read.whole("deals.perPlayerLimit", d.perPlayerLimit),
			topPercent: read.whole("deals.topPercent", d.topPercent),
		},
		enabled: draft.enabled,
		markupPercent: read.whole("markupPercent", draft.markupPercent),
		maxCount: read.whole("maxCount", draft.maxCount),
		minCount: read.whole("minCount", draft.minCount),
		perPlayerLimit: read.whole("perPlayerLimit", draft.perPlayerLimit),
		rarities: Object.fromEntries(
			SUPPLY_DROP_QUALITIES.map((q) => {
				const r = draft.rarities[q];
				const at = `rarities.${q}`;
				return [
					q,
					{
						deliveryDays: read.whole(`${at}.deliveryDays`, r.deliveryDays),
						floorPrice: read.money(`${at}.floorPrice`, r.floorPrice),
						gemFloor:
							r.gemFloor.trim() === ""
								? null
								: read.whole(`${at}.gemFloor`, r.gemFloor),
						stock: read.whole(`${at}.stock`, r.stock),
						weight: read.whole(`${at}.weight`, r.weight),
					},
				];
			})
		) as SupplyDropSettings["rarities"],
	};
	const parsed = supplyDropSettingsSchema.safeParse(body);
	if (!parsed.success) {
		for (const issue of parsed.error.issues) {
			const path = issue.path.join(".");
			errors[path] ??= issueText(issue, MONEY.has(String(issue.path.at(-1))));
		}
	}
	return Object.keys(errors).length > 0
		? { errors, settings: null }
		: { errors: null, settings: body };
}
