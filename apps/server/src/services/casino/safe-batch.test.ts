// Break the Safe batch tries (#1199): same cost, odds and records per code as
// single tries, stop on a win / explosion / empty balance, the batch cap and
// concurrent batches (local replica set, shared test database).
import { beforeEach, describe, expect, test } from "bun:test";

import { SAFE_BATCH_MAX } from "@hype/contracts/casino";
import {
	CasinoCounterModel,
	LedgerEntryModel,
	SAFE_RULES,
	SafeAttemptModel,
	SafeModel,
} from "@hype/db";

import { ensureActiveSafe, tryCode } from "./safe";
import { pickUntried, planBatch, tryBatch } from "./safe-batch";
import {
	clearCollections,
	codeOf,
	makeUser,
	profileOf,
	setupTestDb,
} from "./test-helpers";

setupTestDb("safe_batch");
beforeEach(clearCollections);

const activeSafeWithCode = async () => {
	const safe = await SafeModel.findById((await ensureActiveSafe())._id)
		.select("+code")
		.lean();
	if (!safe) {
		throw new Error("no safe");
	}
	return safe;
};

/** `n` wrong codes for the safe whose code is `code`. */
const wrongCodes = (code: number, n: number, from = 1) =>
	Array.from({ length: n }, (_, i) => (code + from + i) % 10_000);

const triedCounter = async () =>
	(await CasinoCounterModel.findOne({ key: "bts_tried" }).lean())?.value ?? 0;

describe("planBatch", () => {
	test("stops at the winning code", () => {
		const plan = planBatch({ code: 7, pot: 0 }, [1, 7, 9], 10);
		expect(plan).toEqual({
			exploded: false,
			fails: 1,
			stop: "won",
			tried: [1, 7],
			won: true,
		});
	});

	test("stops when the coins run out", () => {
		const plan = planBatch({ code: 7, pot: 0 }, [1, 2, 3], 2);
		expect(plan.tried).toEqual([1, 2]);
		expect(plan.stop).toBe("balance");
	});

	test("explodes on the same try a single try would", () => {
		const pot =
			SAFE_RULES.explodeAt -
			SAFE_RULES.failExplodeMargin -
			SAFE_RULES.failIncrement;
		const plan = planBatch({ code: 7, pot }, [1, 2, 3], 10);
		expect(plan.tried).toEqual([1, 2]);
		expect(plan.stop).toBe("exploded");
	});
});

describe("pickUntried", () => {
	test("picks distinct untried codes, fewer when few are left", () => {
		const tried = new Set(
			Array.from({ length: SAFE_RULES.codeSpace - 3 }, (_, i) => i)
		);
		const picked = pickUntried(tried, 10);
		expect(new Set(picked)).toEqual(new Set([9997, 9998, 9999]));
		const fresh = pickUntried(new Set([1, 2, 3]), 50);
		expect(new Set(fresh).size).toBe(50);
		expect(fresh.some((c) => c >= 1 && c <= 3)).toBe(false);
	});
});

describe("tryBatch", () => {
	test("costs, pot, attempt rows, ledger and bts_tried match single tries", async () => {
		const [one, many] = await Promise.all([
			makeUser({ luckycoins: 100 }),
			makeUser({ luckycoins: 100 }),
		]);
		const safe = await activeSafeWithCode();
		const singles = wrongCodes(safe.code, 4);
		for (const code of singles) {
			// biome-ignore lint/performance/noAwaitInLoops: single tries in order
			await tryCode(one, code);
		}
		const afterSingles = await SafeModel.findById(safe._id).lean();
		const res = await tryBatch(many, { codes: wrongCodes(safe.code, 4, 10) });
		expect(res.result).toBe("failed");
		expect(res.codes).toHaveLength(4);
		expect(res.spent).toBe(4 * SAFE_RULES.attemptCost);
		expect(res.stop).toBeNull();
		expect(res.winningCode).toBeNull();
		expect(res.message).toBe("None of the 4 codes worked.");
		const after = await SafeModel.findById(safe._id).lean();
		// Four batch codes move the pot and the count exactly like four singles.
		expect((after?.pot ?? 0) - (afterSingles?.pot ?? 0)).toBe(
			(afterSingles?.pot ?? 0) - safe.pot
		);
		expect(after?.attemptCount).toBe(8);
		expect(res.pot).toBe(after?.pot ?? -1);
		expect((await profileOf(one.id))?.luckycoins).toBe(80);
		expect((await profileOf(many.id))?.luckycoins).toBe(80);
		expect(res.luckycoins).toBe(80);
		expect(await SafeAttemptModel.countDocuments({ userId: many.userId })).toBe(
			4
		);
		expect(
			await LedgerEntryModel.countDocuments({
				reason: "casino.safe.attempt",
				userId: many.userId,
			})
		).toBe(4);
		expect(await triedCounter()).toBe(8);
	});

	test("random count picks untried codes and skips codes anyone tried", async () => {
		const user = await makeUser({ luckycoins: 500 });
		const safe = await activeSafeWithCode();
		const other = await makeUser({ luckycoins: 5 });
		const [taken] = wrongCodes(safe.code, 1);
		await tryCode(other, taken as number);
		const res = await tryBatch(user, { count: 25 });
		expect(res.codes.length).toBeGreaterThan(0);
		expect(new Set(res.codes).size).toBe(res.codes.length);
		expect(res.codes).not.toContain(taken);
		expect(res.spent).toBe(res.codes.length * SAFE_RULES.attemptCost);
		if (res.result === "failed") {
			expect(res.codes).toHaveLength(25);
		}
	});

	test("stops at the first winning code and charges only the codes tried", async () => {
		const user = await makeUser({ luckycoins: 50 });
		const safe = await activeSafeWithCode();
		const [before, after] = wrongCodes(safe.code, 2);
		const res = await tryBatch(
			user,
			{ codes: [before as number, safe.code, after as number] },
			String(safe._id)
		);
		expect(res.result).toBe("unlocked");
		expect(res.stop).toBe("won");
		expect(res.winningCode).toBe(safe.code);
		expect(res.codes).toEqual([before as number, safe.code]);
		expect(res.spent).toBe(2 * SAFE_RULES.attemptCost);
		expect(res.pot).toBe(SAFE_RULES.basePot + SAFE_RULES.failIncrement);
		const p = await profileOf(user.id);
		expect(p?.luckycoins).toBe(40);
		expect(p?.credits).toBe(res.pot);
		expect(
			await SafeAttemptModel.countDocuments({ code: after, safeId: safe._id })
		).toBe(0);
		const ended = await SafeModel.findById(safe._id).lean();
		expect(ended?.status).toBe("unlocked");
		expect(ended?.attemptCount).toBe(2);
		expect(await SafeModel.countDocuments({ status: "active" })).toBe(1);
	});

	test("explodes the safe partway like single tries", async () => {
		const user = await makeUser({ luckycoins: 50 });
		const safe = await activeSafeWithCode();
		await SafeModel.updateOne(
			{ _id: safe._id },
			{
				$set: {
					pot:
						SAFE_RULES.explodeAt -
						SAFE_RULES.failExplodeMargin -
						SAFE_RULES.failIncrement,
				},
			}
		);
		const res = await tryBatch(user, { codes: wrongCodes(safe.code, 5) });
		expect(res.exploded).toBe(true);
		expect(res.stop).toBe("exploded");
		expect(res.codes).toHaveLength(2);
		expect((await profileOf(user.id))?.luckycoins).toBe(40);
		expect((await SafeModel.findById(safe._id).lean())?.status).toBe(
			"exploded"
		);
	});

	test("balance runs out partway: stops there and says so", async () => {
		const user = await makeUser({ luckycoins: 17 });
		const res = await tryBatch(user, { count: 10 });
		if (res.result === "failed") {
			expect(res.codes).toHaveLength(3);
			expect(res.stop).toBe("balance");
			expect(res.message).toContain("Out of lucky coins after 3 of 10");
		}
		expect((await profileOf(user.id))?.luckycoins).toBe(
			17 - res.codes.length * SAFE_RULES.attemptCost
		);
		const broke = await makeUser({ luckycoins: 4 });
		expect(await codeOf(tryBatch(broke, { count: 2 }))).toBe("INSUFFICIENT");
		expect(
			await SafeAttemptModel.countDocuments({ userId: broke.userId })
		).toBe(0);
	});

	test("batch cap and validation; an error charges nothing", async () => {
		const user = await makeUser({ luckycoins: 1000 });
		const safe = await activeSafeWithCode();
		expect(await codeOf(tryBatch(user, { count: SAFE_BATCH_MAX + 1 }))).toBe(
			"INVALID_BATCH"
		);
		expect(
			await codeOf(
				tryBatch(user, { codes: wrongCodes(safe.code, SAFE_BATCH_MAX + 1) })
			)
		).toBe("INVALID_BATCH");
		expect(await codeOf(tryBatch(user, { codes: [1, 1] }))).toBe(
			"INVALID_BATCH"
		);
		expect(await codeOf(tryBatch(user, {}))).toBe("INVALID_BATCH");
		expect(await codeOf(tryBatch(user, { codes: [10_000] }))).toBe(
			"INVALID_CODE"
		);
		const [taken, fresh] = wrongCodes(safe.code, 2);
		await tryCode(user, taken as number);
		expect(
			await codeOf(
				tryBatch(user, { codes: [fresh as number, taken as number] })
			)
		).toBe("CODE_TRIED");
		expect((await profileOf(user.id))?.luckycoins).toBe(995);
		expect(await SafeAttemptModel.countDocuments({})).toBe(1);
	});

	test("concurrent batches never overspend or try a code twice", async () => {
		const user = await makeUser({ luckycoins: 50 });
		const other = await makeUser({ luckycoins: 50 });
		const results = await Promise.all([
			codeOf(tryBatch(user, { count: 10 })),
			codeOf(tryBatch(user, { count: 10 })),
			codeOf(tryBatch(other, { count: 10 })),
		]);
		expect(results).toContain("OK");
		const attempts = await SafeAttemptModel.find({}).lean();
		const codes = attempts.map((a) => `${a.safeId}:${a.code}`);
		expect(new Set(codes).size).toBe(codes.length);
		const spent = (id: string) =>
			profileOf(id).then((p) => 50 - (p?.luckycoins ?? 0));
		expect(await spent(user.id)).toBe(
			attempts.filter((a) => String(a.userId) === user.id).length *
				SAFE_RULES.attemptCost
		);
		expect(await spent(user.id)).toBeLessThanOrEqual(50);
		expect((await profileOf(user.id))?.luckycoins).toBeGreaterThanOrEqual(0);
	});
});
