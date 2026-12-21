// Partner XP (titantf/titan#1146): the key, the signature and the line rules.
// No database needed.
import { describe, expect, test } from "bun:test";

import {
	newPartnerKey,
	partnerIdFromAuth,
	partnerSignature,
	sha256Hex,
	signatureValid,
	timestampFresh,
} from "./keys";
import { baseXpOf, shareOf } from "./rules";

const PARTNER_ID = "0123456789abcdef01234567";
const STEAM_ID = "76561198000000001";

describe("keys", () => {
	test("a new key carries the partner id and stores only the secret's hash", () => {
		const { key, keyHash, keyHint } = newPartnerKey(PARTNER_ID);
		expect(key.startsWith(`tpk_${PARTNER_ID}_`)).toBe(true);
		const secret = key.slice(`tpk_${PARTNER_ID}_`.length);
		expect(secret.length).toBeGreaterThanOrEqual(40);
		expect(keyHash).toBe(sha256Hex(secret));
		expect(key.endsWith(keyHint)).toBe(true);
		expect(newPartnerKey(PARTNER_ID).key).not.toBe(key);
	});

	test("the bearer header names the partner, never the secret", () => {
		expect(partnerIdFromAuth(`Bearer tpk_${PARTNER_ID}`)).toBe(PARTNER_ID);
		expect(partnerIdFromAuth(`Bearer tpk_${PARTNER_ID}_secret`)).toBeNull();
		expect(partnerIdFromAuth("Bearer gs_abc")).toBeNull();
		expect(partnerIdFromAuth(undefined)).toBeNull();
	});

	test("the request time must be within five minutes", () => {
		expect(timestampFresh("1766400000", 1_766_400_100)).toBe(true);
		expect(timestampFresh("1766400000", 1_766_400_301)).toBe(false);
		expect(timestampFresh("1766400000.5", 1_766_400_000)).toBe(false);
		expect(timestampFresh(undefined, 1_766_400_000)).toBe(false);
	});

	test("the signature matches the plugin's test vector", () => {
		// Same vector as titan-partner.sp's `sm_titan_partner_selftest`.
		const input = {
			keyHash: sha256Hex("test-secret"),
			partnerId: PARTNER_ID,
			payload: '{"v":1}',
			timestamp: "1766400000",
		};
		expect(input.keyHash).toBe(
			"9caf06bb4436cdbfa20af9121a626bc1093c4f54b31c0fa937957856135345b6"
		);
		const signature =
			"b70acc6a865181975d39e02cdd783fd1f820fdfca9901cf370ffa8ce26e98e82";
		expect(partnerSignature(input)).toBe(signature);
		expect(signatureValid(input, signature)).toBe(true);
		expect(signatureValid(input, signature.toUpperCase())).toBe(true);
		expect(signatureValid({ ...input, payload: '{"v":2}' }, signature)).toBe(
			false
		);
		expect(signatureValid(input, "abc")).toBe(false);
		expect(signatureValid(input, undefined)).toBe(false);
	});
});

describe("line rules", () => {
	const window = { at: 1_766_400_300, from: 1_766_400_000 };

	test("time on a team and kills pay titan's own rates", () => {
		// 300 s → 85 XP, 2 kills → 60 XP
		expect(baseXpOf({ kill: 2, seconds: 300, steamId: STEAM_ID }, window)).toBe(
			145
		);
	});

	test("play time is capped to the window", () => {
		const short = { at: 1_766_400_060, from: 1_766_400_000 };
		// 70 s (60 + 10 s slack) → 19 XP
		expect(baseXpOf({ seconds: 3600, steamId: STEAM_ID }, short)).toBe(19);
	});

	test("counters are capped to what the window can hold", () => {
		// 5 minutes: at most 5 × 30 + 3 kills
		expect(
			baseXpOf({ kill: 100_000, seconds: 0, steamId: STEAM_ID }, window)
		).toBe(153 * 30);
		// 5 minutes: at most 5 × 2 + 3 rounds won
		expect(
			baseXpOf({ roundWon: 50, seconds: 0, steamId: STEAM_ID }, window)
		).toBe(13 * 500);
	});

	test("Mann vs. Machine counters count on MvM maps only", () => {
		const line = {
			missionCompleted: 5,
			robotKill: 100,
			seconds: 0,
			steamId: STEAM_ID,
		};
		expect(baseXpOf(line, window)).toBe(0);
		// one mission per report (2000) + 100 robots × 0.325
		expect(baseXpOf(line, { ...window, mvm: true })).toBe(2032);
	});

	test("the tier share rounds down", () => {
		expect(shareOf(1000, 25)).toBe(250);
		expect(shareOf(3, 25)).toBe(0);
		expect(shareOf(145, 100)).toBe(145);
	});
});
