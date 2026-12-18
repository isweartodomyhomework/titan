// #804 proofs for buying flair: the same request ten times at once charges
// once, ten different items at once with credits for one buy one, ten new
// requests for one item own it once, and a failure after the debit (the
// unlock row cannot be written) charges nothing. Single requests:
// sources.test.ts.
import { afterEach, describe, expect, test } from "bun:test";
import { FLAIR, flairPriceCents } from "@hype/contracts/flair-catalog";
import { FlairUnlockModel, LedgerEntryModel } from "@hype/db";

import {
	makeUser,
	type Oid,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { type ArmedFailpoint, failOnCall } from "../market/testing/failpoint";
import { buyFlair } from "./buy";

setupTestDb("flair_buy_once");

const N = 10;
const ITEM = "hat-party";
const PRICE = 3000;

let armed: ArmedFailpoint | null = null;
afterEach(() => {
	armed?.restore();
	armed = null;
});

async function player(credits: number) {
	const userId = await makeUser({ credits });
	const steamId = (await profileOf(userId))?.steamId ?? "";
	return { steamId, userId };
}

const creditsOf = async (p: { userId: Oid }) =>
	(await profileOf(p.userId))?.credits;
const buys = (p: { userId: Oid }) =>
	LedgerEntryModel.countDocuments({
		reason: { $regex: "^flair\\.buy:" },
		userId: p.userId,
	});
const owned = (steamId: string) => FlairUnlockModel.countDocuments({ steamId });

describe("flair buy: once", () => {
	test("the same request 10 times at once charges once", async () => {
		const p = await player(10_000);
		const { ok, failed } = await race(N, () =>
			buyFlair(p.steamId, ITEM, "req-same-0001")
		);
		expect(failed).toHaveLength(0);
		expect(ok.filter((r) => !r.replayed)).toHaveLength(1);
		expect(await creditsOf(p)).toBe(10_000 - PRICE);
		expect(await buys(p)).toBe(1);
		expect(await owned(p.steamId)).toBe(1);
	});

	test("10 new requests for one item own it once", async () => {
		const p = await player(100_000);
		const { ok } = await race(N, (i) =>
			buyFlair(p.steamId, ITEM, `req-new-${String(i).padStart(4, "0")}`)
		);
		expect(ok.filter((r) => !r.replayed)).toHaveLength(1);
		expect(await creditsOf(p)).toBe(100_000 - PRICE);
		expect(await buys(p)).toBe(1);
		expect(await owned(p.steamId)).toBe(1);
	});

	test("credits for one: 10 different items at once buy one, never below 0", async () => {
		const items = FLAIR.filter((i) => flairPriceCents(i) === PRICE).slice(0, N);
		expect(items).toHaveLength(N);
		const p = await player(PRICE);
		const { ok } = await race(N, (i) =>
			buyFlair(
				p.steamId,
				items[i]?.id ?? "",
				`req-one-${String(i).padStart(4, "0")}`
			)
		);
		expect(ok).toHaveLength(1);
		expect(await creditsOf(p)).toBe(0);
		expect(await buys(p)).toBe(1);
		expect(await owned(p.steamId)).toBe(1);
	});

	test("a failure after the debit charges nothing; the retry buys once", async () => {
		const p = await player(10_000);
		armed = failOnCall(FlairUnlockModel, "create", 1);
		await expect(buyFlair(p.steamId, ITEM, "req-fail-0001")).rejects.toThrow(
			"failpoint"
		);
		armed.restore();
		armed = null;
		expect(await creditsOf(p)).toBe(10_000);
		expect(await buys(p)).toBe(0);
		expect(await owned(p.steamId)).toBe(0);
		const retry = await buyFlair(p.steamId, ITEM, "req-fail-0001");
		expect(retry.replayed).toBe(false);
		expect(await creditsOf(p)).toBe(10_000 - PRICE);
		expect(await buys(p)).toBe(1);
	});
});
