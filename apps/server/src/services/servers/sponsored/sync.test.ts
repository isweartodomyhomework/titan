// Sponsored servers by GameServer id (#672 S2) against the real database:
// the sync job backfills rows from active Startup orders (idempotent, no
// rows for unmatched orders), ends rows whose order is over, leaves staff
// choices alone; the sponsor lookup uses the row and falls back to the old
// IP match only while a server has no row.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	GameServerModel,
	mongoose,
	ProfileModel,
	SponsoredServerModel,
	StartupOrderModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";
import { findServerSponsor } from "./lookup";
import { syncSponsoredServers } from "./sync";

const OWNER = new mongoose.Types.ObjectId();
const OWNER_STEAM = "76561198000000501";
const DAY = 86_400_000;
let orderNumber = 0;

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[GameServerModel, SponsoredServerModel, StartupOrderModel].map((m) =>
			m.syncIndexes()
		)
	);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await clearTestDatabase();
	await ProfileModel.create({
		name: "Owner",
		steamId: OWNER_STEAM,
		userId: OWNER,
	});
});

const server = (address: string) =>
	GameServerModel.create({ address, region: "SEA" });

const order = (ip: string, extra: Record<string, unknown> = {}) => {
	orderNumber += 1;
	return StartupOrderModel.create({
		amountCents: 1000,
		gamemode: "MvM",
		ip,
		nextPaymentAt: new Date(Date.now() + 10 * DAY),
		number: orderNumber,
		plan: "Monthly",
		region: "SEA",
		status: "active",
		userId: OWNER,
		...extra,
	});
};

describe("syncSponsoredServers", () => {
	test("an empty database: nothing to do, twice", async () => {
		const zero = { created: 0, ended: 0, skipped: 0, unmatched: 0, updated: 0 };
		expect(await syncSponsoredServers()).toEqual(zero);
		expect(await syncSponsoredServers()).toEqual(zero);
	});

	test("backfills matched orders once and counts the unmatched ones", async () => {
		const exact = await server("203.0.113.10:27015");
		const bare = await server("203.0.113.11:27015");
		await server("203.0.113.12:27015");
		await server("203.0.113.12:27016");
		const a = await order("203.0.113.10:27015", { plan: "Annually" });
		await order("203.0.113.11");
		await order("203.0.113.12"); // two servers on that host: ambiguous
		await order("198.51.100.1:27015"); // no such server
		await order("203.0.113.10:27015", { status: "cancelled" });

		const first = await syncSponsoredServers();
		expect(first).toMatchObject({ created: 2, unmatched: 2, updated: 0 });
		expect(await SponsoredServerModel.countDocuments({})).toBe(2);
		const row = await SponsoredServerModel.findOne({
			gameServerId: exact._id,
		}).lean();
		expect(row).toMatchObject({
			active: true,
			plan: "Annually",
			source: "order",
			steamId: OWNER_STEAM,
		});
		expect(String(row?.orderId)).toBe(String(a._id));
		expect(
			await SponsoredServerModel.exists({ gameServerId: bare._id })
		).not.toBeNull();

		const second = await syncSponsoredServers();
		expect(second).toMatchObject({ created: 0, ended: 0, updated: 0 });
		expect(await SponsoredServerModel.countDocuments({})).toBe(2);
	});

	test("an order that ends ends its row; the row is kept", async () => {
		const s = await server("203.0.113.20:27015");
		const o = await order("203.0.113.20:27015");
		await syncSponsoredServers();
		await StartupOrderModel.updateOne(
			{ _id: o._id },
			{ $set: { status: "expired" } }
		);
		expect(await syncSponsoredServers()).toMatchObject({ ended: 1 });
		const row = await SponsoredServerModel.findOne({
			gameServerId: s._id,
		}).lean();
		expect(row?.active).toBe(false);
		expect(row?.endedAt).toBeInstanceOf(Date);
	});

	test("adopted rows and staff removals win over the order", async () => {
		const adopted = await server("203.0.113.30:27015");
		const removed = await server("203.0.113.31:27015");
		await SponsoredServerModel.create({
			gameServerId: adopted._id,
			source: "adopted",
			steamId: OWNER_STEAM,
			userId: OWNER,
		});
		await order("203.0.113.30:27015");
		const o = await order("203.0.113.31:27015");
		await SponsoredServerModel.create({
			active: false,
			gameServerId: removed._id,
			orderId: o._id,
			removedById: new mongoose.Types.ObjectId(),
			source: "order",
			userId: OWNER,
		});
		expect(await syncSponsoredServers()).toMatchObject({
			created: 0,
			skipped: 2,
			updated: 0,
		});
		const rows = await SponsoredServerModel.find({}).lean();
		expect(rows.map((r) => [r.source, r.active]).sort()).toEqual([
			["adopted", true],
			["order", false],
		]);
	});

	test("an adopted row past its paid time ends", async () => {
		const s = await server("203.0.113.40:27015");
		await SponsoredServerModel.create({
			gameServerId: s._id,
			paidUntil: new Date(Date.now() - DAY),
			source: "adopted",
			userId: OWNER,
		});
		expect(await syncSponsoredServers()).toMatchObject({ ended: 1 });
	});
});

describe("findServerSponsor", () => {
	test("no row: the old IP match, address or bare host", async () => {
		const s = await server("203.0.113.50:27015");
		expect(await findServerSponsor(s)).toBeNull();
		await order("203.0.113.50", { steamId: OWNER_STEAM });
		expect(await findServerSponsor(s)).toEqual({
			steamId: OWNER_STEAM,
			userId: String(OWNER),
		});
	});

	test("a row decides by GameServer id, whatever the IP says", async () => {
		const s = await server("203.0.113.60:27015");
		const other = new mongoose.Types.ObjectId();
		const row = await SponsoredServerModel.create({
			gameServerId: s._id,
			source: "adopted",
			steamId: "76561198000000502",
			userId: other,
		});
		await order("203.0.113.60:27015", { steamId: OWNER_STEAM });
		expect(await findServerSponsor(s)).toEqual({
			steamId: "76561198000000502",
			userId: String(other),
		});

		await SponsoredServerModel.updateOne(
			{ _id: row._id },
			{ $set: { active: false } }
		);
		// Inactive row: no sponsor, and no fallback to the IP match.
		expect(await findServerSponsor(s)).toBeNull();
	});

	test("an order row lasts while its order is active", async () => {
		const s = await server("203.0.113.61:27015");
		const o = await order("203.0.113.61:27015", { steamId: OWNER_STEAM });
		await syncSponsoredServers();
		expect(await findServerSponsor(s)).toMatchObject({
			userId: String(OWNER),
		});
		await StartupOrderModel.updateOne(
			{ _id: o._id },
			{ $set: { status: "cancelled" } }
		);
		expect(await findServerSponsor(s)).toBeNull();
	});

	test("an adopted row past its paid time gives no perks", async () => {
		const s = await server("203.0.113.62:27015");
		await SponsoredServerModel.create({
			gameServerId: s._id,
			paidUntil: new Date(Date.now() - DAY),
			source: "adopted",
			userId: OWNER,
		});
		expect(await findServerSponsor(s)).toBeNull();
	});
});
