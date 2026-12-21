// Admin rank titles (#945, #1164): a current staff member with admin XP
// holds exactly their rank's title; a rank-up swaps it, leaving staff takes
// it back. Staff who had a rank before these titles existed get theirs in a
// silent backfill of its own, and an XP grant that moves the rank syncs the
// title at once.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	AdminXpEventModel,
	mongoose,
	NotificationModel,
	StoreItemModel,
	TitleGrantModel,
	UserModel,
} = await import("@hype/db");
await import("../../services");
const { grantAdminXp } = await import("../admin-xp/ledger");
const { activeTitleKeys } = await import("./grants");
const {
	ADMIN_RANK_TITLE_DEFINITIONS,
	ADMIN_RANK_TITLE_KEYS,
	adminRankTitleKeyForXp,
} = await import("./admin-rank-titles");
const {
	adminRankTitlesBackfilled,
	ensureRoleTitleDefinitions,
	ROLE_TITLE_BACKFILL_ID,
	runRoleTitleSync,
	syncRoleTitlesOf,
} = await import("./role-sync");
const { roleTitleSyncsSettled } = await import("./role-sync-soon");
const { makePlayer } = await import("./testing");

type Player = Awaited<ReturnType<typeof makePlayer>>;

const DAY = 86_400_000;

const staffUser = (player: Player, role: string) =>
	UserModel.collection.insertOne({
		_id: player.userId,
		email: `${player.steamId}@steam.invalid`,
		emailVerified: false,
		name: "staff",
		role,
		steamId: player.steamId,
	} as never);

let seq = 0;
/** A ledger row worth `xp`, three days ago (outside today's caps). */
const giveXp = (player: Player, xp: number) => {
	seq += 1;
	return AdminXpEventModel.collection.insertOne({
		backfill: false,
		baseXp: xp,
		createdAt: new Date(Date.now() - 3 * DAY),
		key: `event:seed-${seq}:grant`,
		kind: "grant",
		reason: "seed",
		source: "event",
		sourceId: `seed-${seq}`,
		target: null,
		userId: player.userId,
		where: "Website",
		xp,
	});
};

const keysOf = async (player: Player) =>
	(await activeTitleKeys(player.userId)).sort();

const notices = (player: Player) =>
	NotificationModel.countDocuments({
		recipientId: player.userId,
		type: "title.granted",
	});

/** The role titles' backfill ran before the rank titles existed. */
const oldBackfillDone = () =>
	mongoose.connection
		.collection<{ _id: string; at: Date; changed: number }>("data_migrations")
		.insertOne({ _id: ROLE_TITLE_BACKFILL_ID, at: new Date(), changed: 0 });

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("rank titles", () => {
	test("one per rank, named and coloured like the badge", async () => {
		await ensureRoleTitleDefinitions();
		const items = await StoreItemModel.find(
			{ titleKey: { $in: [...ADMIN_RANK_TITLE_KEYS] } },
			{ function: 1, name: 1, titleKey: 1 }
		).lean();
		expect(items).toHaveLength(ADMIN_RANK_TITLE_DEFINITIONS.length);
		const byKey = new Map(items.map((i) => [i.titleKey, i]));
		expect(byKey.get("role.rank.recruit")).toMatchObject({
			function: "6B7280",
			name: "Title: Recruit",
		});
		expect(byKey.get("role.rank.paragon")).toMatchObject({
			function: "B8860B",
			name: "Title: Paragon",
		});
	});

	test("the rank of an XP total, none at 0", () => {
		expect(adminRankTitleKeyForXp(0)).toBeNull();
		expect(adminRankTitleKeyForXp(-20)).toBeNull();
		expect(adminRankTitleKeyForXp(1)).toBe("role.rank.recruit");
		expect(adminRankTitleKeyForXp(999)).toBe("role.rank.recruit");
		expect(adminRankTitleKeyForXp(1000)).toBe("role.rank.warden");
		expect(adminRankTitleKeyForXp(50 * 30 * 29)).toBe("role.rank.paragon");
	});
});

describe("backfill of the rank titles", () => {
	test("staff who already have a rank get it silently, once", async () => {
		await oldBackfillDone();
		// The title items exist on a live site; beforeEach cleared them here.
		await ensureRoleTitleDefinitions();
		const mod = await makePlayer();
		await staffUser(mod, "mod");
		await giveXp(mod, 1200);
		const fresh = await makePlayer();
		await staffUser(fresh, "admin");
		const former = await makePlayer();
		await staffUser(former, "user");
		await giveXp(former, 5000);

		// Before the rank backfill the per-player sync leaves ranks alone.
		await syncRoleTitlesOf(mod.userId);
		expect(await keysOf(mod)).toEqual(["role.mod"]);

		const first = await runRoleTitleSync();
		expect(first).toMatchObject({ backfill: false, rankBackfill: true });
		expect(await adminRankTitlesBackfilled()).toBe(true);
		expect(await keysOf(mod)).toEqual(["role.mod", "role.rank.warden"]);
		expect(await keysOf(fresh)).toEqual(["role.admin"]);
		expect(await keysOf(former)).toEqual([]);
		const rank = await TitleGrantModel.findOne({
			key: "role.rank.warden",
		}).lean();
		expect(rank?.source).toBe("backfill");
		// The Mod title came from the per-player sync, with its notice.
		expect(await notices(mod)).toBe(1);

		const second = await runRoleTitleSync();
		expect(second).toMatchObject({
			granted: 0,
			rankBackfill: false,
			revoked: 0,
		});
	});
});

describe("after the backfill", () => {
	test("a rank-up swaps the title; leaving staff takes it back", async () => {
		const mod = await makePlayer();
		await staffUser(mod, "mod");
		await giveXp(mod, 500);
		await runRoleTitleSync();
		expect(await keysOf(mod)).toEqual(["role.mod", "role.rank.recruit"]);

		await giveXp(mod, 600);
		expect(await syncRoleTitlesOf(mod.userId)).toMatchObject({
			granted: 1,
			revoked: 1,
		});
		expect(await keysOf(mod)).toEqual(["role.mod", "role.rank.warden"]);
		expect(await notices(mod)).toBe(1);

		await UserModel.updateOne({ _id: mod.userId }, { $set: { role: "user" } });
		expect(await runRoleTitleSync()).toMatchObject({ revoked: 2 });
		expect(await keysOf(mod)).toEqual([]);
	});

	test("an XP grant that moves the rank syncs the title at once", async () => {
		const mod = await makePlayer();
		await staffUser(mod, "mod");
		await giveXp(mod, 950);
		await runRoleTitleSync();
		expect(await keysOf(mod)).toEqual(["role.mod", "role.rank.recruit"]);

		const grant = await grantAdminXp({
			reason: "hosted an event",
			source: "event",
			sourceId: "event-rank-up",
			userId: mod.userId,
		});
		expect(grant).toMatchObject({ status: "granted", xp: 100 });
		await roleTitleSyncsSettled();
		expect(await keysOf(mod)).toEqual(["role.mod", "role.rank.warden"]);
		expect(await notices(mod)).toBe(1);
	});
});
