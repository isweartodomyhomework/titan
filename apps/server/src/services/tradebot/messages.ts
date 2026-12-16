// Decline reasons of the trade bot as the text a player reads.

/** Tradebot decline reason codes (sent by the bot) → user-facing text. */
export const DECLINE_MESSAGES: Record<string, string> = {
	ADMIN_FAILED: "Staff closed this order.",
	CONFIRMATION_REQUIRED:
		"Steam asked the bot for a mobile confirmation, which it never gives. The offer was cancelled; send a new one.",
	DESCRIPTIONS_UNAVAILABLE:
		"Steam could not show the items in your offer for a long time. Send a new offer.",
	ESCROW:
		"Your account has a trade hold (Steam Guard Mobile Authenticator required for instant trades).",
	GIVES_ITEMS:
		"The offer asked for items from the bot. Only give items, do not ask for any.",
	INVALID_ITEM: "The offer contained items that are not part of your order.",
	MANUAL_ORDER:
		"You still have a metal order from before the bot. Cancel it in the exchange, start a new order there and use its code.",
	MISSING_CODE: "The trade offer message did not contain your order code.",
	NO_ITEMS: "The offer contained no items.",
	NOT_TRADABLE: "One or more items in the offer are not tradable.",
	ORDER_ALREADY_PAID:
		"This order was already paid. Create a new order to trade more.",
	ORDER_CANCELLED:
		"This order was cancelled. Create a new order and use its code.",
	ORDER_EXPIRED: "This order had expired. Create a new order and use its code.",
	ORDER_HELD:
		"Another offer for this order is already on hold for manual review. Do not send more offers.",
	ORDER_NOT_FOUND: "No open order matched the code in the offer.",
	ORDER_NOT_PENDING:
		"Your order was already being processed with another offer.",
	PARTNER_MISMATCH: "The order code belongs to a different Steam account.",
	REAL_TIME_TRADE: "Real-time trades are not accepted. Send a trade offer.",
	STEAM_FAILED:
		"The trade was cancelled or failed on Steam, so your items were not taken.",
	WRONG_COUNT: "The offer did not contain exactly the items of your order.",
};

export const declineMessage = (reason: string): string =>
	DECLINE_MESSAGES[reason] ?? "Your trade offer was declined.";
