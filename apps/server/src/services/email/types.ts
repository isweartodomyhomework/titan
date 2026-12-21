// Shared contract between the email pipeline (core) and the templates (content).

export const EMAIL_CATEGORIES = ["account", "recap", "news"] as const;
export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

export type EmailKind =
	| "verify-address"
	| "account-deleted"
	| "sign-in-link"
	| "receipt"
	| "gift-received"
	| "trade-offer"
	| "trade-completed"
	| "market-sold"
	| "ban-notice"
	| "appeal-result"
	| "ticket-reply"
	| "monthly-recap"
	| "season-result"
	| "birthday"
	| "news";

export interface RenderedEmail {
	readonly html: string;
	readonly subject: string;
	readonly text: string;
}

export interface EnqueueEmailInput {
	readonly data: Record<string, unknown>;
	/** Same key twice = one email. Example: `monthly-recap:<userId>:2026-11`. */
	readonly idempotencyKey: string;
	readonly kind: EmailKind;
	/**
	 * verify-address: the not yet verified address the code goes to.
	 * account-deleted: the verified address saved before the account was
	 * erased. Every other kind goes to the player's verified contact email.
	 */
	readonly to?: string;
	readonly userId: string;
}

/** Kinds sent to `to` as given, not looked up from the account. */
export const ADDRESS_GIVEN_KINDS: ReadonlySet<EmailKind> = new Set([
	"verify-address",
	"account-deleted",
]);

/**
 * Kinds whose outbox row is removed once it is sent or given up: mail to an
 * account that no longer exists keeps no address behind.
 */
export const FORGET_AFTER_SEND_KINDS: ReadonlySet<EmailKind> = new Set([
	"account-deleted",
]);

export type EnqueueEmailResult =
	| { readonly status: "queued" }
	| { readonly status: "duplicate" }
	| {
			readonly status: "skipped";
			readonly reason:
				| "no-address"
				| "unverified"
				| "opted-out"
				| "suppressed"
				| "disabled";
	  };

export const KIND_CATEGORY: Record<EmailKind, EmailCategory | "required"> = {
	"verify-address": "required",
	"account-deleted": "required",
	"sign-in-link": "required",
	receipt: "required",
	"gift-received": "account",
	"trade-offer": "account",
	"trade-completed": "account",
	"market-sold": "account",
	"ban-notice": "required",
	"appeal-result": "required",
	"ticket-reply": "account",
	"monthly-recap": "recap",
	"season-result": "recap",
	birthday: "recap",
	news: "news",
};
