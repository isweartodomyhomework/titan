// Pure trade offer validation. An offer with an order code pays that order with
// keys or refined, nothing else; an offer without one may be a donation, which
// the backend decides. Anything that asks the bot for an item is declined. Item
// identity comes
// from Steam's asset descriptions attached to the offer (market_hash_name,
// tradable, marketable, craftability, def_index) — never from the free-text
// message.

/** ETradeOfferState values (steam-tradeoffer-manager), kept local so this file has no Steam deps. */
export const OfferState = {
	Accepted: 3,
	Active: 2,
	Canceled: 6,
	CanceledBySecondFactor: 10,
	Countered: 4,
	CreatedNeedsConfirmation: 9,
	Declined: 7,
	Expired: 5,
	InEscrow: 11,
	Invalid: 1,
	InvalidItems: 8,
} as const;

/** ETradeStatus (steam-tradeoffer-manager) of the exchange behind an accepted offer. */
export const TradeStatus = {
	Committed: 2,
	Complete: 3,
	EscrowRollback: 11,
	Failed: 4,
	FullSupportRollback: 6,
	InEscrow: 10,
	Init: 0,
	PartialSupportRollback: 5,
	PreCommitted: 1,
	RollbackAbandoned: 9,
	RollbackFailed: 8,
	SupportRollback_Selective: 7,
} as const;
/** Steam is still committing the trade: wait. */
export const TRADE_IN_PROGRESS = new Set<number>([
	TradeStatus.Init,
	TradeStatus.PreCommitted,
	TradeStatus.Committed,
]);
/** The items went back (failed commit, support rollback, escrow rollback): never pay / reverse a payment. */
export const TRADE_ROLLED_BACK = new Set<number>([
	TradeStatus.Failed,
	TradeStatus.PartialSupportRollback,
	TradeStatus.FullSupportRollback,
	TradeStatus.SupportRollback_Selective,
	TradeStatus.RollbackFailed,
	TradeStatus.RollbackAbandoned,
	TradeStatus.EscrowRollback,
]);

export const KEY_APPID = 440;
export const KEY_CONTEXTID = "2";
export const KEY_MARKET_HASH_NAME = "Mann Co. Supply Crate Key";
/** TF2 schema: Mann Co. Supply Crate Key, Unique quality. */
export const KEY_DEF_INDEX = "5021";
export const KEY_QUALITY = "6";
export const REFINED_MARKET_HASH_NAME = "Refined Metal";
/** TF2 schema: Refined Metal. */
export const REFINED_DEF_INDEX = "5002";
/** Give up waiting for Steam's item descriptions after this long (offer age). */
export const DESCRIPTIONS_MAX_WAIT_MS = 30 * 60_000;
/** Never ask the backend about more than this many codes per message. */
export const MAX_CODES_PER_OFFER = 3;

/** The two items an order can ask for (same words as the backend). */
export type BotItem = "keys" | "refined";

export interface OfferItem {
	amount?: number;
	appid: number;
	assetid: string;
	contextid: string;
	/** false when a description line says "( Not Usable in Crafting )" (uncraftable variant). */
	craftable?: boolean;
	/** TF2 app_data.def_index (when Steam sends it). */
	defIndex?: string;
	/** From the asset description; undefined when descriptions failed to load. */
	market_hash_name?: string;
	marketable?: boolean;
	/** TF2 app_data.quality (when Steam sends it). */
	quality?: string;
	tradable?: boolean;
}

/** Plain snapshot of a TradeOffer (built by the Steam adapter or test fixtures). */
export interface OfferSnapshot {
	/** When the offer was created (ms), if known. */
	createdAt?: number | null;
	fromRealTimeTrade: boolean;
	glitched: boolean;
	id: string;
	isOurOffer: boolean;
	itemsToGive: OfferItem[];
	itemsToReceive: OfferItem[];
	message: string;
	/** Partner SteamID64. */
	partner: string;
	state: number;
}

export type DeclineReason =
	| "GIVES_ITEMS"
	| "NO_ITEMS"
	| "INVALID_ITEM"
	| "NOT_TRADABLE"
	| "ORDER_NOT_FOUND"
	| "PARTNER_MISMATCH"
	| "ORDER_EXPIRED"
	| "ORDER_NOT_PENDING"
	| "WRONG_COUNT"
	| "ESCROW"
	| "REAL_TIME_TRADE"
	| "DESCRIPTIONS_UNAVAILABLE"
	| "ORDER_HELD"
	| "ORDER_CANCELLED"
	| "ORDER_ALREADY_PAID";

export type Decision =
	| { action: "accept"; assetIds: string[]; orderId: string }
	/** `reason` is one of ours, or the backend's word about a donation. */
	| { action: "decline"; detail?: string; reason: string }
	/** Names no order: the backend says whether it is a gift. */
	| { action: "donation" }
	| { action: "hold"; detail?: string; reason: DeclineReason }
	| { action: "ignore"; reason: string }
	/** Transient problem (e.g. descriptions not loaded): try again on the next poll. */
	| { action: "retry"; reason: string };

export type Precheck =
	| { ok: true; assetIds: string[]; codes: string[]; item: BotItem }
	/** `codes` are kept on failure so the payer can still be told why. */
	| { ok: false; codes: string[]; decision: Decision };

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const GROUP = `[${CODE_ALPHABET}]{4}`;
const CODE_IN_TEXT = new RegExp(
	`(TITAN|HYPE)[\\s-]?(${GROUP})[\\s-]?(${GROUP})`,
	"g"
);

/**
 * Order codes in a message, canonical "TITAN-XXXX-XXXX" (same grammar as the
 * backend; orders made before the rename keep their "HYPE-" code).
 */
export function extractOrderCodes(text: string): string[] {
	const found = new Set<string>();
	for (const m of text.toUpperCase().matchAll(CODE_IN_TEXT)) {
		found.add(`${m[1]}-${m[2]}-${m[3]}`);
	}
	return [...found].slice(0, MAX_CODES_PER_OFFER);
}

const inTf2Context = (item: OfferItem): boolean =>
	Number(item.appid) === KEY_APPID && String(item.contextid) === KEY_CONTEXTID;

/**
 * A full-value Mann Co. Supply Crate Key. The name alone is not enough:
 * uncraftable keys share it, so the item must also be marketable, carry no
 * "Not Usable in Crafting" line and (when Steam sends app_data) be def_index
 * 5021 of Unique quality.
 */
export const isKeyItem = (item: OfferItem): boolean =>
	inTf2Context(item) &&
	item.market_hash_name === KEY_MARKET_HASH_NAME &&
	(item.amount ?? 1) === 1 &&
	item.marketable === true &&
	item.craftable !== false &&
	(item.defIndex === undefined || item.defIndex === KEY_DEF_INDEX) &&
	(item.quality === undefined || item.quality === KEY_QUALITY);

/**
 * One Refined Metal. Steam never lists metal on the market, so unlike a key it
 * is not marketable.
 */
export const isRefinedItem = (item: OfferItem): boolean =>
	inTf2Context(item) &&
	item.market_hash_name === REFINED_MARKET_HASH_NAME &&
	(item.amount ?? 1) === 1 &&
	item.craftable !== false &&
	(item.defIndex === undefined || item.defIndex === REFINED_DEF_INDEX) &&
	(item.quality === undefined || item.quality === KEY_QUALITY);

/** What the bot recognises an item as; null = nothing an order can ask for. */
export function botItemOf(item: OfferItem): BotItem | null {
	if (isKeyItem(item)) {
		return "keys";
	}
	return isRefinedItem(item) ? "refined" : null;
}

const describe = (i: OfferItem): string =>
	`${i.appid}/${i.contextid} ${i.market_hash_name ?? "?"}${i.craftable === false ? " (uncraftable)" : ""}${i.marketable === false && i.market_hash_name === KEY_MARKET_HASH_NAME ? " (not marketable)" : ""}`;

/** Item names are not here yet; "late" = they were waited for long enough. */
function missingDescriptions(
	offer: OfferSnapshot,
	now: number
): "late" | "wait" | null {
	const complete =
		!offer.glitched &&
		offer.itemsToReceive.every((i) => i.market_hash_name !== undefined);
	if (complete) {
		return null;
	}
	const age = now - (offer.createdAt ?? now);
	return age <= DESCRIPTIONS_MAX_WAIT_MS ? "wait" : "late";
}

type PaidItems =
	| { assetIds: string[]; item: BotItem; ok: true }
	| { detail?: string; ok: false; reason: DeclineReason };

/** An order is paid with one kind of item, all of it tradable. */
function paidItems(items: OfferItem[]): PaidItems {
	const [first] = items;
	const item = first ? botItemOf(first) : null;
	const wrong = items.find((i) => item === null || botItemOf(i) !== item);
	if (wrong || item === null) {
		return {
			detail: wrong && describe(wrong),
			ok: false,
			reason: "INVALID_ITEM",
		};
	}
	if (items.some((i) => i.tradable !== true)) {
		return { ok: false, reason: "NOT_TRADABLE" };
	}
	const assetIds = items.map((i) => String(i.assetid));
	if (new Set(assetIds).size !== assetIds.length) {
		return { detail: "duplicate asset ids", ok: false, reason: "INVALID_ITEM" };
	}
	return { assetIds, item, ok: true };
}

/**
 * Structural checks that need no backend/Steam calls. Order matters:
 * not-ours/not-active → ignore; anything asked from the bot → decline first;
 * items outside TF2 (appid/contextid come from the offer itself) → decline
 * before waiting for descriptions. `now` bounds how long missing
 * descriptions are retried (by offer age, so it survives restarts). An offer
 * without a code goes to the backend as a possible donation, whatever it gives.
 */
export function precheckOffer(
	offer: OfferSnapshot,
	now: number = Date.now()
): Precheck {
	const codes = extractOrderCodes(offer.message);
	const fail = (decision: Decision): Precheck => ({
		codes,
		decision,
		ok: false,
	});
	const decline = (reason: DeclineReason, detail?: string): Precheck =>
		fail(
			detail
				? { action: "decline", detail, reason }
				: { action: "decline", reason }
		);
	if (offer.isOurOffer) {
		return fail({ action: "ignore", reason: "OUR_OFFER" });
	}
	if (offer.state !== OfferState.Active) {
		return fail({ action: "ignore", reason: `STATE_${offer.state}` });
	}
	if (offer.itemsToGive.length > 0) {
		return decline(
			"GIVES_ITEMS",
			`${offer.itemsToGive.length} item(s) requested`
		);
	}
	if (offer.fromRealTimeTrade) {
		return decline("REAL_TIME_TRADE");
	}
	if (offer.itemsToReceive.length === 0) {
		return decline("NO_ITEMS");
	}
	const gift = codes.length === 0;
	const foreign = offer.itemsToReceive.find((i) => !inTf2Context(i));
	if (foreign && !gift) {
		return decline("INVALID_ITEM", describe(foreign));
	}
	const missing = missingDescriptions(offer, now);
	if (missing === "wait") {
		return fail({ action: "retry", reason: "DESCRIPTIONS_MISSING" });
	}
	if (gift) {
		return fail({ action: "donation" });
	}
	if (missing) {
		return decline("DESCRIPTIONS_UNAVAILABLE");
	}
	const paid = paidItems(offer.itemsToReceive);
	return paid.ok
		? { assetIds: paid.assetIds, codes, item: paid.item, ok: true }
		: decline(paid.reason, paid.detail);
}

export interface OrderContext {
	/** Backend match result for the offer's partner + code. */
	match:
		| {
				ok: true;
				order: { count: number; give: BotItem; id: string; steamId: string };
		  }
		| { ok: false; reason: string };
}

const MATCH_REASONS = new Set<DeclineReason>([
	"ORDER_NOT_FOUND",
	"PARTNER_MISMATCH",
	"ORDER_EXPIRED",
	"ORDER_NOT_PENDING",
	"ORDER_HELD",
	"ORDER_CANCELLED",
	"ORDER_ALREADY_PAID",
]);

/** Order checks (after the backend lookup): right partner, right item, exact count. */
export function checkOrder(
	offer: OfferSnapshot,
	pre: Extract<Precheck, { ok: true }>,
	ctx: OrderContext
): Decision | null {
	if (!ctx.match.ok) {
		const reason = MATCH_REASONS.has(ctx.match.reason as DeclineReason)
			? (ctx.match.reason as DeclineReason)
			: "ORDER_NOT_FOUND";
		return { action: "decline", reason };
	}
	// Defence in depth: the backend matched on partner already.
	if (ctx.match.order.steamId !== offer.partner) {
		return { action: "decline", reason: "PARTNER_MISMATCH" };
	}
	const { count, give } = ctx.match.order;
	if (pre.item !== give) {
		return {
			action: "decline",
			detail: `got ${pre.item}, need ${give}`,
			reason: "INVALID_ITEM",
		};
	}
	if (pre.assetIds.length !== count) {
		return {
			action: "decline",
			detail: `got ${pre.assetIds.length}, need ${count}`,
			reason: "WRONG_COUNT",
		};
	}
	return null;
}

export type EscrowPolicy = "decline" | "hold";

/** Trade holds: any escrow days on either side → decline (or hold for review). */
export function checkEscrow(
	escrow: { me: number; them: number },
	policy: EscrowPolicy
): Decision | null {
	if (escrow.me > 0 || escrow.them > 0) {
		const detail = `me=${escrow.me}d them=${escrow.them}d`;
		return policy === "hold"
			? { action: "hold", detail, reason: "ESCROW" }
			: { action: "decline", detail, reason: "ESCROW" };
	}
	return null;
}

/** Full decision from every input (used by tests and as documentation of the order of checks). */
export function evaluateOffer(
	offer: OfferSnapshot,
	ctx: {
		escrow: { me: number; them: number };
		match: OrderContext["match"];
		policy: EscrowPolicy;
	}
): Decision {
	const pre = precheckOffer(offer);
	if (!pre.ok) {
		return pre.decision;
	}
	const order = checkOrder(offer, pre, { match: ctx.match });
	if (order) {
		return order;
	}
	const escrow = checkEscrow(ctx.escrow, ctx.policy);
	if (escrow) {
		return escrow;
	}
	if (!ctx.match.ok) {
		return { action: "decline", reason: "ORDER_NOT_FOUND" };
	}
	return {
		action: "accept",
		assetIds: pre.assetIds,
		orderId: ctx.match.order.id,
	};
}
