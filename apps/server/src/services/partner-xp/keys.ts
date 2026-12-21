// Partner keys and request signatures (titantf/titan#1146).
//
//   key        tpk_<partner id, 24 hex>_<secret>   shown to staff once
//   stored     sha256hex(secret)                    (PartnerServer.keyHash)
//   request    Authorization: Bearer tpk_<partner id>
//              x-titan-timestamp: <unix seconds>
//              x-titan-signature: hex(HMAC-SHA256(sha256hex(secret), canonical))
//
// The secret never leaves the game server: the plugin hashes it once and
// signs with the hash, the API signs with the stored hash. The canonical
// string (`partnerCanonical`, @hype/contracts/partner-xp) covers the partner
// id, the request time and the sha256 of the payload.
import {
	createHash,
	createHmac,
	randomBytes,
	timingSafeEqual,
} from "node:crypto";

import {
	PARTNER_KEY_PREFIX,
	PARTNER_SIGNATURE_SKEW_S,
	partnerCanonical,
} from "@hype/contracts/partner-xp";

const BEARER_RE = /^Bearer tpk_([a-f0-9]{24})$/u;
const HEX64_RE = /^[a-f0-9]{64}$/u;
const TIMESTAMP_RE = /^\d{9,11}$/u;

export const sha256Hex = (data: string): string =>
	createHash("sha256").update(data, "utf8").digest("hex");

/** A new key for a partner server: the full key (shown once) and what is stored. */
export function newPartnerKey(partnerId: string): {
	key: string;
	keyHash: string;
	keyHint: string;
} {
	const secret = randomBytes(32).toString("base64url");
	return {
		key: `${PARTNER_KEY_PREFIX}${partnerId}_${secret}`,
		keyHash: sha256Hex(secret),
		keyHint: secret.slice(-4),
	};
}

/** The partner id of `Authorization: Bearer tpk_<id>`, else null. */
export function partnerIdFromAuth(header: string | undefined): string | null {
	const m = BEARER_RE.exec(header ?? "");
	return m ? (m[1] as string) : null;
}

export function partnerSignature(input: {
	keyHash: string;
	partnerId: string;
	payload: string;
	timestamp: string;
}): string {
	const canonical = partnerCanonical({
		partnerId: input.partnerId,
		payloadSha256: sha256Hex(input.payload),
		timestamp: input.timestamp,
	});
	return createHmac("sha256", input.keyHash).update(canonical).digest("hex");
}

/** True when the request time is a unix second close enough to `nowS`. */
export function timestampFresh(
	timestamp: string | undefined,
	nowS: number
): boolean {
	if (!(timestamp && TIMESTAMP_RE.test(timestamp))) {
		return false;
	}
	return Math.abs(Number(timestamp) - nowS) <= PARTNER_SIGNATURE_SKEW_S;
}

/** Constant-time check of the signature header against the expected HMAC. */
export function signatureValid(
	input: {
		keyHash: string;
		partnerId: string;
		payload: string;
		timestamp: string;
	},
	signature: string | undefined
): boolean {
	const given = (signature ?? "").toLowerCase();
	if (!HEX64_RE.test(given)) {
		return false;
	}
	const expected = Buffer.from(partnerSignature(input), "utf8");
	return timingSafeEqual(Buffer.from(given, "utf8"), expected);
}
