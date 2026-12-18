// Guild picks on the contracts hub (#797): a member takes a contract their
// guild picked this week even when the board has no copy of it, the board
// shows the pick to members only, and a copy on the board is left for others.
// Plus `openAtPick`, which lets a run already open at the pick count.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { HubTakeResultSchema } from "@hype/contracts/contracts-hub";
import { weekStart } from "@hype/contracts/guilds-week";
import {
	ContractOfferModel,
	ContractRunModel,
	GuildContractWeekModel,
	GuildMemberModel,
	mongoose,
} from "@hype/db";
import { player, seedContract } from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { hubHarness } from "../../testing/hub-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { card, codeOf, hubOf, send } = await hubHarness();
const { openAtPick } = await import("../../services/guilds/contract-bars");

setDefaultTimeout(60_000);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const take = (contractId: unknown, user: mongoose.Types.ObjectId) =>
	send("POST", `/hub/contracts/${String(contractId)}/take`, user);

/** A guild with `member` in it that picked `contractId` this week. */
async function guildPicked(
	member: mongoose.Types.ObjectId,
	contractId: mongoose.Types.ObjectId
) {
	const guildId = new mongoose.Types.ObjectId();
	await GuildMemberModel.create({ guildId, userId: member });
	await GuildContractWeekModel.create({
		guildId,
		members: 1,
		picks: [
			{
				contractId,
				pickedAt: new Date(),
				pickedById: member,
			},
		],
		weekStart: new Date(weekStart(Date.now())),
	});
}

describe("guild picks on the hub", () => {
	test("a member takes a pick that is not on the board; others cannot", async () => {
		const me = await player(0);
		const outsider = await player(0);
		const pick = await seedContract("Guild Job", { category: "side" }, 0);
		await guildPicked(me.userId, pick.contractId);

		const mine = await hubOf(await send("GET", "/hub", me.userId));
		expect(card(mine.contracts, String(pick.contractId))?.status).toBe(
			"offered"
		);
		const theirs = await hubOf(await send("GET", "/hub", outsider.userId));
		expect(card(theirs.contracts, String(pick.contractId))).toBeUndefined();

		const refused = await take(pick.contractId, outsider.userId);
		expect(refused.status).toBe(409);
		expect(await codeOf(refused)).toBe("OFFER_GONE");

		const res = await take(pick.contractId, me.userId);
		expect(res.status).toBe(200);
		const body = HubTakeResultSchema.parse(await res.json());
		const run = await ContractRunModel.findById(body.runId).lean();
		expect(run).toMatchObject({ status: "active", userId: me.userId });
		expect(run?.offerId).toBeUndefined();
	});

	test("a member's take leaves the board's copy of the pick for others", async () => {
		const me = await player(0);
		const other = await player(0);
		const pick = await seedContract("Shared Job", { category: "side" }, 1);
		await guildPicked(me.userId, pick.contractId);

		expect((await take(pick.contractId, me.userId)).status).toBe(200);
		expect(await ContractOfferModel.countDocuments()).toBe(1);
		expect((await take(pick.contractId, other.userId)).status).toBe(200);
		expect(await ContractOfferModel.countDocuments()).toBe(0);
	});
});

describe("openAtPick", () => {
	const pick = Date.UTC(2026, 11, 16, 4);
	const at = (hours: number) => new Date(pick + hours * 3_600_000);

	test("runs started at or after the pick belong to it", () => {
		expect(openAtPick({ acceptedAt: at(0), status: "rewarded" }, pick)).toBe(
			true
		);
		expect(openAtPick({ acceptedAt: at(5), status: "active" }, pick)).toBe(
			true
		);
	});

	test("a run started before the pick counts only if it was still open", () => {
		expect(openAtPick({ acceptedAt: at(-60), status: "active" }, pick)).toBe(
			true
		);
		expect(
			openAtPick(
				{ acceptedAt: at(-6), status: "rewarded", updatedAt: at(2) },
				pick
			)
		).toBe(true);
		expect(
			openAtPick(
				{ acceptedAt: at(-6), status: "rewarded", updatedAt: at(-1) },
				pick
			)
		).toBe(false);
	});
});
