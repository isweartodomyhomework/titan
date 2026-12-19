// Medal Shower (#935) drops ordinary floor XP badges: each pickup is an
// `economy.loot` xpBadge like any other, so the badges share the one per-kind
// hourly cap (LOOT_CAP) whatever source the plugin reports for them.
import { describe, expect, test } from "bun:test";
import { GameEventModel } from "@hype/db";
import { economyLoot } from "@hype/game-contract";
import {
	A,
	B,
	joined,
	loot,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";

setupEconomyTests();

/** Well above the xpBadge cap, so the test does not pin the cap itself. */
const PAST_PICKUPS = 2000;

/** `n` applied xpBadge pickups of `steamId` from `source`, ten minutes ago. */
async function pastBadges(
	serverId: string,
	steamId: string,
	source: string,
	n: number
) {
	const at = new Date(Date.now() - 10 * 60_000);
	await GameEventModel.insertMany(
		Array.from({ length: n }, (_, i) => ({
			class: "value",
			eventId: `seed:${i + 1}`,
			expiresAt: new Date(Date.now() + 86_400_000),
			installId: "seed",
			occurredAt: at,
			payload: { kind: "xpBadge", role: "team", source },
			payloadHash: `seed${i + 1}`,
			receivedAt: at,
			seq: i + 1,
			serverId,
			status: "applied",
			steamId,
			type: economyLoot.type,
		}))
	);
}

describe("Medal Shower badges and the xpBadge hourly cap (#935)", () => {
	test("badges from any source count toward the same cap", async () => {
		const sim = await simServer();
		await joined(sim, A, B);
		await pastBadges(sim.serverId, A, "death", PAST_PICKUPS);
		const capped = ["drop", "supplyDrop", "supplyChest", "vault"].map(
			(source) => loot(sim, A, { kind: "xpBadge", source })
		);
		const fresh = loot(sim, B, { kind: "xpBadge", source: "drop" });
		const { results } = await sim.flush();
		for (const row of capped) {
			expect(results.get(sim.eventId(row.seq))).toMatchObject({
				code: "LOOT_CAP",
				status: "rejected",
			});
		}
		expect(results.get(sim.eventId(fresh.seq))?.status).toBe("applied");
	});
});
