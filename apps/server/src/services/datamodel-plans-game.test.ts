// Query-plan guards for the game-server reads of #41 / #475: the in-game shop
// catalog rev and `since` delta pages read store_items from the `updatedAt`
// index, and the contract board reads live offers in `{ expiresAt, _id }`
// order from an index (covered, no blocking sort). Each case profiles the real
// service function or explains the exact query shape.
import { beforeAll, describe, expect, test } from "bun:test";
import { ContractOfferModel, StoreItemModel } from "@hype/db";

import {
	expectIndexed,
	explainFind,
	profiledReads,
} from "../testing/plan-checks";
import { N, oid, raw, setupPlanDatabase, t0 } from "./datamodel-plans.fixtures";
import { liveOfferGroups } from "./game/challenges-contracts/contract-offers";

setupPlanDatabase("game", []);

/** Models these suites need besides the shared fixture models. */
const MODELS = [StoreItemModel, ContractOfferModel];
const CONTRACTS = Array.from({ length: 20 }, () => oid());
/** Offers 0…1499 expired before `now`, 1500…2999 expire after it. */
const now = new Date(t0 + (N / 2) * 1000 - 500);
/** Live offers per contract: (N / 2) / 20. */
const LIVE_PER_CONTRACT = 75;

beforeAll(async () => {
	await Promise.all(
		MODELS.map((m) => m.createCollection().then(() => m.syncIndexes()))
	);
	await Promise.all([
		raw(StoreItemModel, (i) => ({
			createdAt: new Date(t0),
			name: `Item ${i}`,
			price: 100 + (i % 50),
			quality: "Unique",
			updatedAt: new Date(t0 + i * 1000),
		})),
		raw(ContractOfferModel, (i) => ({
			contractId: CONTRACTS[i % CONTRACTS.length],
			expiresAt: new Date(t0 + i * 1000),
			stockedAt: new Date(t0),
		})),
	]);
}, 180_000);

describe("in-game shop catalog (store_items.updatedAt)", () => {
	test("the catalog rev reads the newest updatedAt from the index", async () => {
		// Exact shape of catalogSection() in game/store/catalog.ts.
		const { docs, plan } = await explainFind(
			StoreItemModel.findOne({}, { updatedAt: 1 }).sort({ updatedAt: -1 })
		);
		expect(plan).toContain("IXSCAN");
		expect(plan).not.toContain('"SORT"');
		expect(docs).toBeLessThanOrEqual(1);
	});

	test("a `since` delta page examines only the changed items", async () => {
		// Exact shape of catalogPage({ since }) in game/store/catalog.ts.
		const changed = 10;
		const since = new Date(t0 + (N - changed) * 1000);
		const { docs, plan } = await explainFind(
			StoreItemModel.find({ updatedAt: { $gte: since } })
				.sort({ _id: 1 })
				.limit(50)
		);
		expect(plan).toContain("IXSCAN");
		expect(docs).toBeLessThanOrEqual(changed);
	});
});

describe("contract board (contract_offers)", () => {
	test("all live offers come from the index in board order, covered", async () => {
		const ops = await profiledReads(async () => {
			const groups = await liveOfferGroups(now);
			expect(groups.size).toBe(CONTRACTS.length);
		});
		expectIndexed(ops, "contract_offers", 0);
	});

	test("one contract's live offers come from the index in board order", async () => {
		const contractId = CONTRACTS[0] ?? oid();
		const ops = await profiledReads(async () => {
			const groups = await liveOfferGroups(now, contractId);
			const group = groups.get(String(contractId));
			expect(group?.available).toBe(LIVE_PER_CONTRACT);
		});
		expectIndexed(ops, "contract_offers", 0);
	});

	test("both board indexes end in _id (docs/CONVENTIONS.md cursor sorts)", () => {
		const declared = ContractOfferModel.schema.indexes();
		const keys = declared.map(([k]) => JSON.stringify(k));
		const board = JSON.stringify({ expiresAt: 1, _id: 1, contractId: 1 });
		const one = JSON.stringify({ contractId: 1, expiresAt: 1, _id: 1 });
		expect(keys).toContain(board);
		expect(keys).toContain(one);
	});
});
