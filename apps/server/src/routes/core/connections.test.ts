// Settings > Connections: Steam (never unlinked) and the linked Discord and
// GitHub accounts: listing, showing on the profile and unlinking, each only on
// my own account, through the real app and Better Auth sessions.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import type { Connections } from "@hype/contracts/core";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

const DB_URL = SERVER_TEST_DB_URL;
process.env.DATABASE_URL = DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	AccountModel,
	DeviceSessionModel,
	mongoose,
	ProfileModel,
	SessionModel,
	UserModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;

interface Login {
	cookie: string;
	sessionId: string;
	token: string;
}
interface TestUser extends Login {
	id: string;
	steamId: string;
}

async function login(userId: string): Promise<Login> {
	const ctx = await auth.$context;
	const session = await ctx.internalAdapter.createSession(userId);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
		sessionId: String(session.id),
		token: session.token,
	};
}

let seq = 0;
async function makeUser(profile: Record<string, unknown> = {}) {
	seq += 1;
	const steamId = String(76_561_198_310_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `conn-${seq}`,
			steamId,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `conn-${seq}`,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
		...profile,
	});
	return { id: user.id, steamId, ...(await login(user.id)) } as TestUser;
}

const call = (
	method: string,
	path: string,
	as: { cookie: string },
	body?: unknown
) =>
	app.request(path, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			"content-type": "application/json",
			cookie: as.cookie,
			origin: ORIGIN,
		},
		method,
	});

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
		DeviceSessionModel.init(),
		AccountModel.init(),
	]);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("/api/core/settings/connections", () => {
	test("DELETE /connections/discord removes only my Discord link", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const now = new Date();
		await AccountModel.collection.insertMany([
			{
				accountId: "d-a",
				createdAt: now,
				providerId: "discord",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
			{
				accountId: "d-b",
				createdAt: now,
				providerId: "discord",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(b.id),
			},
			{
				accountId: a.steamId,
				createdAt: now,
				providerId: "steam",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
		]);
		const res = await call(
			"DELETE",
			"/api/core/settings/connections/discord",
			a
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ removed: true });
		expect(await AccountModel.countDocuments({ providerId: "discord" })).toBe(
			1
		);
		expect(await AccountModel.countDocuments({ accountId: "d-b" })).toBe(1);
		expect(await AccountModel.countDocuments({ providerId: "steam" })).toBe(1);
		const again = await call(
			"DELETE",
			"/api/core/settings/connections/discord",
			a
		);
		expect(await again.json()).toEqual({ removed: false });
	});

	test("GET /connections lists Discord and GitHub with their profile setting and the Contributor repos", async () => {
		const a = await makeUser();
		const now = new Date("2026-12-14T06:17:00Z");
		await AccountModel.collection.insertMany([
			{
				accountId: "gh-a",
				contributions: [{ commits: 4, repo: "titantf/hype" }],
				contributionsSyncedAt: now,
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
				username: "octo-a",
			},
			{
				accountId: "d-conn",
				createdAt: now,
				providerId: "discord",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
		]);
		const res = await call("GET", "/api/core/settings/connections", a);
		expect(res.status).toBe(200);
		const body = (await res.json()) as Connections;
		expect(body.github).toEqual({
			accountId: "gh-a",
			contributions: [{ commits: 4, repo: "titantf/hype" }],
			linkedAt: now.toISOString(),
			showOnProfile: true,
			syncedAt: now.toISOString(),
			username: "octo-a",
		});
		// Discord is hidden from the profile until the player turns it on.
		expect(body.discord).toMatchObject({
			showOnProfile: false,
			username: null,
		});
		expect(typeof body.githubEnabled).toBe("boolean");
		expect(typeof body.discordEnabled).toBe("boolean");
		expect(body.steam.steamId).toBe(a.steamId);
	});

	test("PATCH /connections/:provider shows or hides only my linked account", async () => {
		const a = await makeUser();
		const b = await makeUser();
		const now = new Date();
		await AccountModel.collection.insertMany([
			{
				accountId: "gh-patch-a",
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
				username: "octo-patch",
			},
			{
				accountId: "gh-patch-b",
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(b.id),
				username: "octo-other",
			},
		]);
		const res = await call(
			"PATCH",
			"/api/core/settings/connections/github",
			a,
			{ showOnProfile: false }
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ showOnProfile: false });
		const mine = await AccountModel.findOne({ accountId: "gh-patch-a" }).lean();
		expect(mine?.showOnProfile).toBe(false);
		const theirs = await AccountModel.findOne({
			accountId: "gh-patch-b",
		}).lean();
		expect(theirs?.showOnProfile).toBeUndefined();

		const notLinked = await call(
			"PATCH",
			"/api/core/settings/connections/discord",
			a,
			{ showOnProfile: true }
		);
		expect(notLinked.status).toBe(404);
		expect(await notLinked.json()).toMatchObject({
			error: { code: "NOT_LINKED" },
		});

		const steam = await call(
			"PATCH",
			"/api/core/settings/connections/steam",
			a,
			{ showOnProfile: false }
		);
		expect(steam.status).toBe(400);
		const extra = await call(
			"PATCH",
			"/api/core/settings/connections/github",
			a,
			{ accountId: "x", showOnProfile: true }
		);
		expect(extra.status).toBe(400);
	});

	test("DELETE /connections/github removes my GitHub link and its Contributor data; Steam can't be unlinked", async () => {
		const a = await makeUser();
		const now = new Date();
		await AccountModel.collection.insertMany([
			{
				accountId: "gh-del-a",
				contributions: [{ commits: 1, repo: "titantf/hype" }],
				createdAt: now,
				providerId: "github",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
				username: "octo-del",
			},
			{
				accountId: a.steamId,
				createdAt: now,
				providerId: "steam",
				updatedAt: now,
				userId: new mongoose.Types.ObjectId(a.id),
			},
		]);
		const res = await call(
			"DELETE",
			"/api/core/settings/connections/github",
			a
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ removed: true });
		expect(await AccountModel.countDocuments({ accountId: "gh-del-a" })).toBe(
			0
		);

		const steam = await call(
			"DELETE",
			"/api/core/settings/connections/steam",
			a
		);
		expect(steam.status).toBe(400);
		expect(
			await AccountModel.countDocuments({
				providerId: "steam",
				userId: new mongoose.Types.ObjectId(a.id),
			})
		).toBe(1);
		// Better Auth's own unlink endpoint is closed for every provider.
		const direct = await app.request("/api/auth/unlink-account", {
			body: JSON.stringify({ providerId: "steam" }),
			headers: {
				"content-type": "application/json",
				cookie: a.cookie,
				origin: ORIGIN,
			},
			method: "POST",
		});
		expect(direct.status).toBe(403);
		expect(
			await AccountModel.countDocuments({
				providerId: "steam",
				userId: new mongoose.Types.ObjectId(a.id),
			})
		).toBe(1);
	});
});
