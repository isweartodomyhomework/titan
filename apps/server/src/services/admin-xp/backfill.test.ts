// Admin XP backfill (#1202): past work becomes ledger rows with the live
// keys and rules, marked backfill; reruns and live grants never count twice.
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
import type { XpUser } from "./testing";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	AdminXpEventModel,
	BanModel,
	ForumThreadModel,
	GameEventModel,
	mongoose,
	ServerLogModel,
} = await import("@hype/db");
await import("../../services");
const { orderSteps, runAdminXpBackfill, summaryLine } = await import(
	"./backfill"
);
const { collectBans, collectComms } = await import("./backfill-moderation");
const { collectRemovals, collectServerIssues } = await import(
	"./backfill-site"
);
const { adminXpForBan } = await import("./hooks-bans");
const { adminXpForRemoval } = await import("./hooks-site");
const { makeXpUser } = await import("./testing");

const MIN = 60_000;
const DAY = 86_400_000;
const at = new Date("2026-12-10T12:00:00Z");
const later = (ms: number) => new Date(at.getTime() + ms);
const now = new Date("2026-12-20T12:00:00Z");
let seq = 0;

beforeAll(async () => {
	await resetTestDatabase();
}, 30_000);

beforeEach(async () => {
	await Promise.all([
		AdminXpEventModel.deleteMany({}),
		BanModel.collection.deleteMany({}),
		ForumThreadModel.collection.deleteMany({}),
		GameEventModel.collection.deleteMany({}),
	]);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const xpOf = async (userId: XpUser["userId"]) =>
	(await AdminXpEventModel.find({ userId }).lean()).reduce(
		(sum, r) => sum + r.xp,
		0
	);

async function insertBan(
	by: XpUser,
	player: XpUser,
	createdAt: Date,
	revoked?: { at: Date; by?: XpUser }
) {
	const _id = new mongoose.Types.ObjectId();
	await BanModel.collection.insertOne({
		_id,
		bannedById: by.userId,
		createdAt,
		reason: "test",
		revokedAt: revoked?.at ?? null,
		revokedById: revoked?.by?.userId ?? null,
		steamId: player.steamId,
		updatedAt: createdAt,
		userId: player.userId,
	});
	return String(_id);
}

async function insertComm(
	by: XpUser,
	action: string,
	target: XpUser,
	occurredAt: Date
) {
	seq += 1;
	await GameEventModel.collection.insertOne({
		class: "admin",
		installId: "backfill-test",
		occurredAt,
		payload: { action, kind: "action", targetSteamId: target.steamId },
		receivedAt: occurredAt,
		seq,
		serverId: new mongoose.Types.ObjectId(),
		status: "applied",
		type: "admin.log",
		userId: by.userId,
	});
}

describe("runAdminXpBackfill", () => {
	test("a dry run reads the steps and writes nothing", async () => {
		const mod = await makeXpUser("mod");
		const player = await makeXpUser();
		await insertBan(mod, player, at);
		const s = await runAdminXpBackfill({ collectors: [collectBans], now });
		expect(s.write).toBe(false);
		expect(s.steps).toBe(1);
		expect(s.perSource.ban?.steps).toBe(1);
		expect(s.line).toContain("dry run");
		expect(await AdminXpEventModel.countDocuments({})).toBe(0);
	});

	test("bans pay as backfill rows once; a rerun writes nothing", async () => {
		const mod = await makeXpUser("mod");
		const player = await makeXpUser();
		const banId = await insertBan(mod, player, at);
		const first = await runAdminXpBackfill({
			collectors: [collectBans],
			now,
			write: true,
		});
		expect(first.written).toBe(1);
		expect(first.perSource.ban?.xp).toBe(15);
		const row = await AdminXpEventModel.findOne({ sourceId: banId }).lean();
		expect(row?.backfill).toBe(true);
		expect(row?.createdAt.getTime()).toBe(at.getTime());
		const again = await runAdminXpBackfill({
			collectors: [collectBans],
			now,
			write: true,
		});
		expect(again.written).toBe(0);
		expect(again.skipped).toBe(1);
		expect(await xpOf(mod.userId)).toBe(15);
		expect(
			await ServerLogModel.countDocuments({ name: "Admin XP backfill" })
		).toBeGreaterThanOrEqual(2);
	});

	test("a ban the live hook already paid is skipped (same key)", async () => {
		const mod = await makeXpUser("mod");
		const player = await makeXpUser();
		const banId = await insertBan(mod, player, at);
		await adminXpForBan({
			actorId: mod.userId,
			at,
			banId,
			label: "x",
			target: { steamId: player.steamId },
		});
		const s = await runAdminXpBackfill({
			collectors: [collectBans],
			now,
			write: true,
		});
		expect(s.written).toBe(0);
		expect(s.skipped).toBe(1);
		expect(await xpOf(mod.userId)).toBe(15);
	});

	test("lifted bans follow the live take-back rules", async () => {
		const mod = await makeXpUser("mod");
		const admin = await makeXpUser("admin");
		const a = await makeXpUser();
		const b = await makeXpUser();
		// Lifted by other staff within a day: taken back.
		await insertBan(mod, a, at, { at: later(2 * 60 * MIN), by: admin });
		// Lifted by other staff after two days: kept.
		await insertBan(mod, b, later(MIN), { at: later(2 * DAY), by: admin });
		const s = await runAdminXpBackfill({
			collectors: [collectBans],
			now,
			write: true,
		});
		expect(await xpOf(mod.userId)).toBe(15);
		expect(s.perSource.ban?.xp).toBe(15);
		expect(await AdminXpEventModel.countDocuments({ kind: "revoke" })).toBe(1);
	});

	test("repeat decay and the daily cap match the live hooks", async () => {
		const mod = await makeXpUser("mod");
		const players = await Promise.all(
			Array.from({ length: 40 }, () => makeXpUser())
		);
		const ids: string[] = [];
		for (const [i, player] of players.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: rows in order
			ids.push(await insertBan(mod, player, later(i * MIN)));
		}
		await runAdminXpBackfill({ collectors: [collectBans], now, write: true });
		const backfilled = await xpOf(mod.userId);
		await AdminXpEventModel.deleteMany({});
		for (const [i, player] of players.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: live order matters
			await adminXpForBan({
				actorId: mod.userId,
				at: later(i * MIN),
				banId: ids[i] ?? "",
				label: "x",
				target: { steamId: player.steamId },
			});
		}
		expect(backfilled).toBe(await xpOf(mod.userId));
		expect(backfilled).toBeLessThan(40 * 15);
	});

	test("an unmute by other staff within the hour takes the mute back once", async () => {
		const mod = await makeXpUser("mod");
		const admin = await makeXpUser("admin");
		const player = await makeXpUser();
		const other = await makeXpUser();
		await insertComm(mod, "mute", player, at);
		await insertComm(admin, "unmute", player, later(10 * MIN));
		await insertComm(mod, "mute", other, later(3 * 60 * MIN));
		const run = () =>
			runAdminXpBackfill({ collectors: [collectComms], now, write: true });
		await run();
		const after = await xpOf(mod.userId);
		expect(after).toBe(8);
		const again = await run();
		expect(again.written).toBe(0);
		expect(await xpOf(mod.userId)).toBe(after);
		expect(await AdminXpEventModel.countDocuments({ kind: "revoke" })).toBe(1);
	});

	test("removals: still removed pays, removed then restored nets zero", async () => {
		const mod = await makeXpUser("mod");
		// Three authors: the same-target rule would zero repeats on one.
		const [author, other, third] = await Promise.all([
			makeXpUser(),
			makeXpUser(),
			makeXpUser(),
		]);
		const kept = new mongoose.Types.ObjectId();
		const restored = new mongoose.Types.ObjectId();
		await ForumThreadModel.collection.insertOne({
			_id: kept,
			authorId: author.userId,
			createdAt: at,
			deleted: 2,
			deletedAt: later(MIN),
			deletedById: mod.userId,
			steamId: author.steamId,
		});
		await adminXpForRemoval({
			at: later(MIN),
			author: { steamId: other.steamId, userId: other.userId },
			id: new mongoose.Types.ObjectId(),
			kind: "post",
			staffId: mod.userId,
		});
		const label = `"${third.steamId}"`;
		await ServerLogModel.create([
			{
				actorId: mod.userId,
				createdAt: later(2 * MIN),
				hostname: "Website",
				message: `"mod <><>" deleted forum thread ${String(restored)} by ${label}`,
				name: "mod",
			},
			{
				actorId: mod.userId,
				createdAt: later(3 * MIN),
				hostname: "Website",
				message: `"mod <><>" restored forum thread ${String(restored)} by ${label}`,
				name: "mod",
			},
		]);
		const s = await runAdminXpBackfill({
			collectors: [collectRemovals],
			now,
			write: true,
		});
		// 5 (live post) + 5 (kept thread) + 5 - 5 (restored thread).
		expect(await xpOf(mod.userId)).toBe(10);
		expect(s.perSource.removal?.xp).toBe(5);
	});

	test("server issues without a GitHub token are skipped with a note", async () => {
		const s = await runAdminXpBackfill({
			collectors: [collectServerIssues],
			issues: { token: "" },
			now,
			write: false,
		});
		expect(s.steps).toBe(0);
		expect(s.line).toContain("no GITHUB_ISSUES_TOKEN");
	});
});

describe("orderSteps", () => {
	test("oldest first, grants before take-backs at the same instant", () => {
		const step = (ms: number, kind: "grant" | "revoke") => ({
			at: new Date(ms),
			kind,
			run: () => Promise.resolve({ status: "written" as const }),
			source: "ban" as const,
		});
		const sorted = orderSteps([
			step(2, "grant"),
			step(1, "revoke"),
			step(1, "grant"),
		]);
		expect(sorted.map((s) => `${s.at.getTime()}${s.kind}`)).toEqual([
			"1grant",
			"1revoke",
			"2grant",
		]);
	});
});

describe("summaryLine", () => {
	test("staff, rows written / skipped and XP per source", () => {
		const line = summaryLine({
			earners: 2,
			failed: 0,
			ineligible: 1,
			notes: [],
			perSource: {
				ban: { steps: 3, written: 2, xp: 30 },
				mute: { steps: 1, written: 1, xp: 8 },
			},
			skipped: 4,
			staff: 5,
			steps: 9,
			titles: null,
			write: true,
			written: 3,
		});
		expect(line).toContain("5 staff (2 earned)");
		expect(line).toContain("3 rows written, 5 skipped");
		expect(line).toContain("ban 30, mute 8");
	});
});
