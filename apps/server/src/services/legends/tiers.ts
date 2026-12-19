// Contributor tiers of Defeat the 7 Legends (#775): XP once per player when a
// legend falls or gets away, with a notification. Run by the hourly
// `legends-settle` job; idempotent (a paid row or boss is never paid twice).
import { legendTierOf } from "@hype/contracts/legends-hunt";
import {
	LegendBossModel,
	LegendDamageModel,
	LegendHuntModel,
	type mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { grantProfileXp } from "../core/grant-xp";
import { notify } from "../core/notifications";
import { BOSS_LITE, type BossLite } from "./fight";
import { LEGENDS_PAGE, legendTitle } from "./news";

type Id = mongoose.Types.ObjectId;

/** Contributor tier XP of one boss, once per player. */
async function payBossTiers(boss: BossLite, now: Date): Promise<void> {
	const rows = await LegendDamageModel.find(
		{ bossId: boss._id, damage: { $gte: 1000 }, tierPaidAt: null },
		{ damage: 1, userId: 1 }
	).lean<{ _id: Id; damage: number; userId: Id }[]>();
	const outcome = boss.beatenAt ? "fell" : "got away";
	for (const row of rows) {
		const tier = legendTierOf(row.damage);
		if (!tier) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one player per transaction
		await withTransaction(async (session) => {
			const res = await LegendDamageModel.updateOne(
				{ _id: row._id, tierPaidAt: null },
				{ $set: { tier: tier.id, tierPaidAt: now } },
				{ session }
			);
			if (res.modifiedCount !== 1) {
				return;
			}
			await grantProfileXp(
				row.userId,
				tier.xp,
				{
					meta: { damage: Math.floor(row.damage), tier: tier.id },
					reason: "legends.tier",
					ref: { id: boss._id, type: "LegendBoss" },
				},
				session
			);
			await notify(
				{
					href: LEGENDS_PAGE,
					message: `${legendTitle(boss)} ${outcome}. You dealt ${Math.floor(row.damage).toLocaleString("en-US")} damage: ${tier.label} tier, ${tier.xp.toLocaleString("en-US")} XP.`,
					recipientId: row.userId,
					title: `${tier.label} contributor`,
					type: "legends.tier",
				},
				session
			);
		});
	}
	await LegendBossModel.updateOne(
		{ _id: boss._id, tiersPaidAt: null },
		{ $set: { tiersPaidAt: now } }
	);
}

/** Pay the tiers of every boss that fell or got away and is not paid yet. */
export async function payLegendTiers(now: Date = new Date()): Promise<number> {
	const ended = await LegendHuntModel.find(
		{ endsAt: { $lte: now } },
		{ _id: 1 }
	)
		.lean<{ _id: Id }[]>()
		.then((hunts) => hunts.map((h) => h._id));
	const bosses = await LegendBossModel.find(
		{
			$or: [{ beatenAt: { $ne: null } }, { hunt: { $in: ended } }],
			tiersPaidAt: null,
		},
		BOSS_LITE
	).lean<BossLite[]>();
	for (const boss of bosses) {
		// biome-ignore lint/performance/noAwaitInLoops: one boss at a time
		await payBossTiers(boss, now);
	}
	return bosses.length;
}
