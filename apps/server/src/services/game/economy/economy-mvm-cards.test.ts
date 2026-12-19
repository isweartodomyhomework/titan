// Series 6: Machine Attacks (#247): on an MvM server half the play-timer card
// drops are from the set. Shared harness in economy.fixtures.ts.
import { describe, expect, test } from "bun:test";
import { StoreItemModel } from "@hype/db";

import { clearBoostCache } from "./boosts";
import { serverCtx, setupEconomyTests, simServer } from "./economy.fixtures";
import { rollTimerCard } from "./loot";

setupEconomyTests();

describe("series 6 on MvM servers (#247)", () => {
	test("half the timer cards on an MvM server are series 6, elsewhere any card", async () => {
		await StoreItemModel.insertMany([
			{ name: "Series 1: Scout", quality: "Common", type: "Trading Card" },
			{
				legacyId: 3861,
				name: "Trading Card Series 6: Cymanic",
				quality: "Common",
				type: "Trading Card",
			},
		]);
		const sim = await simServer();
		const pub = await serverCtx(sim);
		const mvm = { ...pub, tags: [...pub.tags, "mvm"] };
		const session = undefined as unknown as Parameters<
			typeof rollTimerCard
		>[0]["session"];
		const at = new Date();
		const flips: [number, number][] = [];
		const coin = (side: number) => (min: number, max: number) => {
			flips.push([min, max]);
			return side;
		};
		// heads on MvM: always the MvM set
		clearBoostCache();
		const heads = await Promise.all(
			Array.from({ length: 6 }, () =>
				rollTimerCard({ occurredAt: at, server: mvm, session }, coin(0))
			)
		);
		expect(heads.map((c) => c?.name)).toEqual(
			new Array(6).fill("Trading Card Series 6: Cymanic")
		);
		expect(flips).toEqual(new Array(6).fill([0, 2]));
		// tails on MvM: any card
		expect(
			await rollTimerCard({ occurredAt: at, server: mvm, session }, coin(1))
		).not.toBeNull();
		// not MvM: no flip, any card
		clearBoostCache();
		flips.length = 0;
		expect(
			await rollTimerCard({ occurredAt: at, server: pub, session }, coin(0))
		).not.toBeNull();
		expect(flips).toEqual([]);
		// no series 6 card to drop: any card instead of none
		await StoreItemModel.deleteOne({ legacyId: 3861 });
		clearBoostCache();
		expect(
			(await rollTimerCard({ occurredAt: at, server: mvm, session }, coin(0)))
				?.name
		).toBe("Series 1: Scout");
	});
});
