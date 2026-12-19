// MvM Cash Pack (#1074) and MvM Tour Ticket (#295) in `store.consume`: both are
// refused off MvM (NOT_MVM) and kept; on MvM the Cash Pack is a plain
// refundable consumable and the Tour Ticket's consume (sent by the plugin on
// `mvm_mission_complete`) grants its owner the TOUR_TICKET_BONUS chest and can
// never be refunded.
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { GameServerModel, ServerLiveModel } from "@hype/db";
import {
	STACK_OF_CHESTS_TABLE,
	type StoreConsumeResult,
	TOUR_TICKET_BONUS,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { NOT_MVM_MESSAGE } from "./mvm-items";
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

const CASH_PACK = 4004;
const TOUR_TICKET = 4005;
/** The legacy chest of the bonus tier (what the `chest` reward kind grants). */
function bonusChestId(): number {
	const row = STACK_OF_CHESTS_TABLE.find(
		(r) => r.quality === TOUR_TICKET_BONUS.tier
	);
	if (!row) {
		throw new Error("no chest of the Tour Ticket's tier");
	}
	return row.legacyId;
}
const BONUS_CHEST = bonusChestId();

let app: App;

setDefaultTimeout(30_000);

beforeAll(async () => {
	app = await setupGameTests([...STORE_MODELS]);
}, 120_000);

beforeEach(resetStore);

async function seed() {
	return await seedItems([
		{
			function: "Item_MvMCashPack",
			legacyId: CASH_PACK,
			name: "MvM Cash Pack",
			price: 2999,
			quality: "Uncommon",
			type: "Consumable",
		},
		{
			function: "Item_MvMTourTicket",
			legacyId: TOUR_TICKET,
			name: "MvM Tour Ticket",
			price: 3999,
			quality: "Rare",
			type: "Consumable",
		},
		{
			function: "Chest",
			legacyId: BONUS_CHEST,
			name: "Chest",
			quality: TOUR_TICKET_BONUS.tier,
		},
	]);
}

/** The server's last live map, as `server.map` or the A2S poller sets it. */
async function onMap(sim: SimServer, map: string) {
	await ServerLiveModel.updateOne(
		{ serverId: sim.serverId },
		{ $set: { map } },
		{ upsert: true }
	);
}

async function consume(sim: SimServer, steamId: string, legacyId: number) {
	const row = sim.emit(
		"store.consume",
		steamId,
		{ itemRef: String(legacyId), slot: 1 },
		{ immediate: true }
	);
	const out = await sim.flush();
	return { ...only(out.results, sim, row.seq), seq: row.seq };
}

describe("MvM-only consumables (#1074, #295)", () => {
	test("refused and kept off MvM, by map or with no live state", async () => {
		const ids = await seed();
		const sim = await createSimServer(app);
		await join(sim, A);
		await give(A, ids.get(CASH_PACK), 1);
		await give(A, ids.get(TOUR_TICKET), 1);

		const noState = await consume(sim, A, CASH_PACK);
		expect(noState.status).toBe("rejected");
		expect(noState.code).toBe("NOT_MVM");

		await onMap(sim, "pl_upward");
		for (const legacyId of [CASH_PACK, TOUR_TICKET]) {
			// biome-ignore lint/performance/noAwaitInLoops: one consume at a time
			const res = await consume(sim, A, legacyId);
			expect(res.status).toBe("rejected");
			expect(res.code).toBe("NOT_MVM");
			expect(res.message).toBe(NOT_MVM_MESSAGE);
		}
		expect(await owned(A, ids.get(CASH_PACK))).toBe(1);
		expect(await owned(A, ids.get(TOUR_TICKET))).toBe(1);
	});

	test("an `mvm` server tag counts as MvM whatever the map", async () => {
		const ids = await seed();
		const sim = await createSimServer(app);
		await GameServerModel.updateOne(
			{ _id: sim.serverId },
			{ $set: { tags: ["mvm"] } }
		);
		await join(sim, A);
		await give(A, ids.get(CASH_PACK), 1);
		await onMap(sim, "itemtest");
		expect((await consume(sim, A, CASH_PACK)).status).toBe("applied");
	});

	test("Cash Pack on MvM: spent, no grants, refundable when undelivered", async () => {
		const ids = await seed();
		const sim = await createSimServer(app);
		await join(sim, A);
		await give(A, ids.get(CASH_PACK), 1);
		await onMap(sim, "mvm_bigrock");

		const used = await consume(sim, A, CASH_PACK);
		expect(used.status).toBe("applied");
		const res = used.result as StoreConsumeResult;
		expect(res.serverSide).toBe(false);
		expect(res.grants).toEqual([]);
		expect(await owned(A, ids.get(CASH_PACK))).toBe(0);

		const back = sim.emit("store.consume.undelivered", A, {
			consumeEventId: sim.eventId(used.seq),
			reason: "left",
		});
		const { results } = await sim.flush();
		expect(only(results, sim, back.seq).status).toBe("applied");
		expect(await owned(A, ids.get(CASH_PACK))).toBe(1);
	});

	test("Tour Ticket on mission complete: spent, owner gets the bonus chest, never refunded", async () => {
		const ids = await seed();
		const sim = await createSimServer(app);
		await join(sim, A);
		await join(sim, B);
		await give(A, ids.get(TOUR_TICKET), 1);
		await onMap(sim, "mvm_bigrock");

		const used = await consume(sim, A, TOUR_TICKET);
		expect(used.status).toBe("applied");
		const res = used.result as StoreConsumeResult;
		expect(res.serverSide).toBe(true);
		expect(res.remaining).toBe(0);
		expect(res.grants).toHaveLength(1);
		expect(res.grants[0]).toMatchObject({
			itemRef: String(BONUS_CHEST),
			quality: TOUR_TICKET_BONUS.tier,
			steamId: A,
		});
		expect(await owned(A, ids.get(TOUR_TICKET))).toBe(0);
		expect(await owned(A, ids.get(BONUS_CHEST))).toBe(1);
		// Only the owner: nobody else on the server gets a chest.
		expect(await owned(B, ids.get(BONUS_CHEST))).toBe(0);

		const back = sim.emit("store.consume.undelivered", A, {
			consumeEventId: sim.eventId(used.seq),
		});
		const { results } = await sim.flush();
		expect(only(results, sim, back.seq).code).toBe("NOT_REFUNDABLE");
		expect(await owned(A, ids.get(TOUR_TICKET))).toBe(0);
	});
});
