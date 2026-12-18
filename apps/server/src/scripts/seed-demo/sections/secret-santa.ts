// Secret Santa: one event taken to a chosen stage, with players in every
// state, so each stage view of /secret-santa can be opened in the real app.
//
//   SEED_SANTA_STAGE=open bun run db:seed:demo            (first seed; default "join")
//   cd apps/server && bun src/scripts/seed-secret-santa.ts --stage open   (rebuild later)
//
// Stages: upcoming, join, waiting, open, done, cancelled. Players act through
// the real API (put a gift in, open); the stage boundaries are crossed the way
// production crosses them (the last match and delivery steps of the jobs),
// after moving the event's schedule around the real clock, which has no API.
//
// The demo catalogue tops out at $99.00, far under the default minimum
// ($270.00, "about 1 refined"), so the demo event uses DEMO_MIN_CENTS.
import {
	SecretSantaEntryModel,
	SecretSantaEventModel,
	SecretSantaParcelModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { grantItems } from "../../../services/inventory";
import {
	type EventDoc,
	SANTA_BLOCKED_FUNCTION_RE,
} from "../../../services/secret-santa/common";
import { autoDeliver } from "../../../services/secret-santa/delivery";
import { finalMatch } from "../../../services/secret-santa/matching";
import { noticeOpen } from "../../../services/secret-santa/notices";
import { returnParcel } from "../../../services/secret-santa/parcels";
import { createEvent } from "../../../services/secret-santa/schedule";
import {
	FIXTURE_STAGES,
	type FixtureStage,
	isFixtureStage,
	scheduleForStage,
} from "../../../services/secret-santa/stage-fixture";
import type { Seeder, SeedUser } from "../context";

export type SeedSantaStage = FixtureStage | "cancelled";
export const SEED_SANTA_STAGES: readonly SeedSantaStage[] = [
	...FIXTURE_STAGES,
	"cancelled",
];

/** Per-item minimum of the demo event: $5.00 (see the note at the top). */
export const DEMO_MIN_CENTS = 500;
const CARDS = [
	"Merry Christmas from a fellow Titan.",
	"Hope this makes your loadout louder.",
	"Happy holidays, see you on the servers.",
	"For your next Medic round.",
	"Something festive for you.",
];
const PAPERS = ["kraft", "candy", "pine", "frost", "tartan"] as const;

const eventYear = () => new Date().getUTCFullYear();
const loadEvent = () =>
	SecretSantaEventModel.findOne({ year: eventYear() }).lean<EventDoc>();

/** Remove the demo event; wrapped items go back to their givers first. */
export async function resetSanta(): Promise<void> {
	const wrapped = await SecretSantaParcelModel.find(
		{ state: "wrapped" },
		{ _id: 1 }
	).lean();
	for (const { _id } of wrapped) {
		await withTransaction((session) =>
			returnParcel(_id, "cancelled", new Date(), session)
		);
	}
	await Promise.all([
		SecretSantaEntryModel.deleteMany({}),
		SecretSantaEventModel.deleteMany({}),
		SecretSantaParcelModel.deleteMany({}),
	]);
}

async function moveTo(stage: FixtureStage): Promise<void> {
	await SecretSantaEventModel.updateOne(
		{ year: eventYear() },
		{ $set: scheduleForStage(stage, new Date()) }
	);
}

/** Give `user` two fresh copies of catalogue items worth more than the minimum; returns the row ids. */
async function giftItems(user: SeedUser, index: number): Promise<string[]> {
	const items = await StoreItemModel.find(
		{
			function: { $not: SANTA_BLOCKED_FUNCTION_RE },
			price: { $gt: DEMO_MIN_CENTS },
		},
		{ _id: 1 }
	)
		.sort({ price: -1, _id: 1 })
		.limit(12)
		.lean();
	if (items.length === 0) {
		throw new Error("No catalogue item is worth more than the demo minimum");
	}
	const owner = { steamId: user.steamId, userId: user.id };
	const rows: string[] = [];
	for (const offset of [0, 5]) {
		const item = items[(index * 2 + offset) % items.length];
		if (item) {
			// Gift stock comes from the player's own drops: history records it so.
			const granted = await grantItems(owner, item._id, 1, undefined, {
				cause: { origin: "drop" },
			});
			rows.push(...granted.map(String));
		}
	}
	return rows;
}

/**
 * Build the event at `stage`. Players (seed users with role "user", in key
 * order): 1 to 5 put a gift in, in order, so 1 and 2 are paired, then 3 and
 * 4, and 5 waits; when joining closes 5 is slotted into a cycle. 6 never
 * joins. On opening day players 1 and 2 have opened their parcel.
 */
export async function buildSanta(
	s: Seeder,
	stage: SeedSantaStage
): Promise<void> {
	const run = Date.now();
	const players = s.players.slice(0, 5);
	const act = (user: SeedUser, method: string, path: string, label: string) =>
		s.call(user, method, `/secret-santa${path}`, undefined, {
			key: `santa:${run}:${user.key}:${label}`,
		});
	const first: FixtureStage = stage === "upcoming" ? "upcoming" : "join";
	const event = await createEvent(eventYear(), {
		minItemValueCents: DEMO_MIN_CENTS,
		schedule: scheduleForStage(first, new Date()),
	});
	if (!event) {
		throw new Error("The demo event already exists");
	}
	if (stage === "upcoming") {
		return;
	}
	for (const [i, player] of players.entries()) {
		await s.call(
			player,
			"PUT",
			"/secret-santa/gift",
			{
				card: CARDS[i % CARDS.length],
				items: await giftItems(player, i),
				paper: PAPERS[i % PAPERS.length],
			},
			{ key: `santa:${run}:${player.key}:gift` }
		);
	}
	if (stage === "join") {
		return;
	}
	if (stage === "cancelled") {
		await s.call(
			s.user("root"),
			"POST",
			"/secret-santa/admin/cancel",
			{ reason: "Demo: cancelled by staff" },
			{ key: `santa:${run}:cancel` }
		);
		return;
	}
	await moveTo("waiting");
	await finalMatch(event._id, new Date());
	if (stage === "waiting") {
		return;
	}
	await moveTo("open");
	const live = await loadEvent();
	if (live) {
		await noticeOpen(live, new Date());
	}
	for (const player of players.slice(0, 2)) {
		await act(player, "POST", "/parcel/open", "open");
	}
	if (stage === "open") {
		return;
	}
	await moveTo("done");
	await autoDeliver(event._id, new Date());
}

/** The seed section: the stage comes from SEED_SANTA_STAGE (default "join"). */
export async function seedSecretSanta(s: Seeder): Promise<void> {
	const wanted = process.env.SEED_SANTA_STAGE ?? "join";
	const stage: SeedSantaStage =
		wanted === "cancelled" || isFixtureStage(wanted) ? wanted : "join";
	await resetSanta();
	await buildSanta(s, stage);
	s.log(`secret santa: event at stage "${stage}"`);
}
