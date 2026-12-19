// Party Pack (#1065): `store.consume` starts +20% XP for everyone on the
// server for 30 minutes; a second one on the same server is refused
// (PARTY_PACK_ACTIVE) and not spent; other servers and an ended pack are free.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { GameServerModel, PartyPackModel } from "@hype/db";
import type { StoreConsumeResult } from "@hype/game-contract";

import type { App } from "../../../app";
import { type GameServerDoc, toServerCtx } from "../core/trust";
import {
	clearBoostCache,
	serverBoostState,
	XP_BONUS_PCT,
	xpBonusPct,
} from "../economy/boosts";
import { localTime } from "../economy/clock";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import {
	A,
	B,
	give,
	join,
	only,
	owned,
	resetStore,
	STORE_MODELS,
	seedItems,
} from "./test-kit";

const C = "76561198000000002";
const PARTY_PACK = 3998;

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(async () => {
	await resetStore();
	clearBoostCache();
});

async function consume(sim: SimServer, steamId: string) {
	const row = sim.emit(
		"store.consume",
		steamId,
		{ itemRef: String(PARTY_PACK), slot: 1 },
		{ immediate: true }
	);
	const out = await sim.flush();
	return only(out.results, sim, row.seq);
}

async function boostOf(sim: SimServer) {
	const doc = await GameServerModel.findById(sim.serverId).lean();
	const server = toServerCtx(doc as unknown as GameServerDoc);
	const at = new Date();
	const state = await serverBoostState(server, at);
	const pct = (s: typeof state) =>
		xpBonusPct({
			local: localTime(at, server.region),
			name: "",
			sessionSeconds: 0,
			state: s,
			userId: "someone-else",
		});
	return {
		added: pct(state) - pct({ ...state, partyPack: null }),
		partyPack: state.partyPack,
	};
}

describe("Party Pack (#1065)", () => {
	test("+20% XP on the server for 30 minutes; a second one is refused and kept", async () => {
		const ids = await seedItems([
			{
				function: "Item_PartyPack",
				legacyId: PARTY_PACK,
				name: "Party Pack",
				price: 7999,
				quality: "Epic",
				type: "Consumable",
			},
		]);
		const item = ids.get(PARTY_PACK);
		const sim = await createSimServer(app);
		await join(sim, A);
		await join(sim, B);
		await give(A, item, 1);
		await give(B, item, 1);
		expect((await boostOf(sim)).added).toBe(0);

		const first = await consume(sim, A);
		expect(first.status).toBe("applied");
		const res = first.result as StoreConsumeResult;
		expect(res.serverSide).toBe(true);
		expect(res.remaining).toBe(0);
		const row = await PartyPackModel.findOne({ serverId: sim.serverId }).lean();
		expect(row?.steamId).toBe(A);
		expect(
			(row?.expiresAt.getTime() ?? 0) - (row?.startedAt.getTime() ?? 0)
		).toBe(30 * 60 * 1000);
		// The 10 s boost cache was dropped on commit: everyone gets it now.
		const boost = await boostOf(sim);
		expect(boost.partyPack?.steamId).toBe(A);
		expect(boost.added).toBe(XP_BONUS_PCT.partyPack);
		expect(XP_BONUS_PCT.partyPack).toBe(20);

		const second = await consume(sim, B);
		expect(second.status).toBe("rejected");
		expect(second.code).toBe("PARTY_PACK_ACTIVE");
		expect(await owned(B, item)).toBe(1);
		expect(await PartyPackModel.countDocuments()).toBe(1);

		// Another server is not blocked.
		const other = await createSimServer(app);
		await join(other, C);
		await give(C, item, 1);
		expect((await consume(other, C)).status).toBe("applied");
		expect((await boostOf(other)).added).toBe(20);

		// Once it has ended, the bonus is gone and a new one can start.
		await PartyPackModel.updateMany(
			{ serverId: sim.serverId },
			{ $set: { expiresAt: new Date(Date.now() - 1000) } }
		);
		clearBoostCache();
		expect((await boostOf(sim)).added).toBe(0);
		expect((await consume(sim, B)).status).toBe("applied");
		expect(await owned(B, item)).toBe(0);
	});
});
