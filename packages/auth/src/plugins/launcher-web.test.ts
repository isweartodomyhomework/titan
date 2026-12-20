// bun test packages/auth/src/plugins
// The launcher's titan.tf pages signed in with the launcher's session (#1136),
// end to end against an in-memory Better Auth instance.
import { afterEach, describe, expect, setSystemTime, test } from "bun:test";

import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { makeSignature } from "better-auth/crypto";

import {
	launcherWeb,
	openedDirectly,
	safeNext,
	WEB_CODE_TTL_SECONDS,
} from "./launcher-web";

const BASE = "http://localhost:3000";
const SECRET = "test-secret-test-secret-test-secret";
const DESKTOP_ORIGIN = "titan-desktop://auth";
const CODE_RE = /^[A-Za-z0-9]{48}$/;

function createTestAuth() {
	return betterAuth({
		// Better Auth skips its origin check under NODE_ENV=test; production has it.
		advanced: { disableOriginCheck: false },
		baseURL: BASE,
		database: memoryAdapter({
			account: [],
			session: [],
			user: [],
			verification: [],
		}),
		plugins: [launcherWeb()],
		secret: SECRET,
		session: {
			additionalFields: {
				scope: { input: false, required: false, type: "string" },
			},
		},
		trustedOrigins: [DESKTOP_ORIGIN],
	});
}

type Auth = ReturnType<typeof createTestAuth>;

/** A signed-in player: their session and the cookie the launcher keeps. */
async function signedIn(auth: Auth, scope?: string) {
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `p${Math.random().toString(36).slice(2)}@steam.invalid`,
			name: "Player",
		},
		{ method: "admin" }
	);
	const session = await ctx.internalAdapter.createSession(
		user.id,
		false,
		scope ? { scope } : undefined
	);
	const signature = await makeSignature(session.token, SECRET);
	const { name } = ctx.authCookies.sessionToken;
	const cookie = `${name}=${encodeURIComponent(`${session.token}.${signature}`)}`;
	return { cookie, name, session, user };
}

function askCode(auth: Auth, cookie: string, origin = DESKTOP_ORIGIN) {
	return auth.handler(
		new Request(`${BASE}/api/auth/launcher/web-code`, {
			body: "{}",
			headers: { "content-type": "application/json", cookie, origin },
			method: "POST",
		})
	);
}

async function codeFor(auth: Auth, cookie: string): Promise<string> {
	const res = await askCode(auth, cookie);
	expect(res.status).toBe(200);
	const body = (await res.json()) as { code: string };
	return body.code;
}

function openPage(
	auth: Auth,
	query: Record<string, string>,
	headers: Record<string, string> = { "sec-fetch-site": "none" }
) {
	return auth.handler(
		new Request(`${BASE}/api/auth/launcher/web?${new URLSearchParams(query)}`, {
			headers,
		})
	);
}

function sessionCookieOf(res: Response, name: string): string | null {
	const line = res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
	return line ?? null;
}

afterEach(() => {
	setSystemTime();
});

describe("launcher web sign-in (#1136)", () => {
	test("the page gets the launcher's own session as a cookie and goes on to the page", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		const res = await askCode(auth, player.cookie);
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe("no-store");
		const body = (await res.json()) as { code: string; expiresAt: string };
		expect(body.code).toMatch(CODE_RE);
		const left = new Date(body.expiresAt).getTime() - Date.now();
		expect(left).toBeGreaterThan(0);
		expect(left).toBeLessThanOrEqual(WEB_CODE_TTL_SECONDS * 1000);

		const page = await openPage(auth, { code: body.code, next: "/play?x=1" });
		expect(page.status).toBe(302);
		expect(page.headers.get("location")).toBe("/play?x=1");
		expect(page.headers.get("cache-control")).toBe("no-store");
		const line = sessionCookieOf(page, player.name) ?? "";
		expect(line).toContain("HttpOnly");
		expect(line.toLowerCase()).toContain("samesite=lax");
		// The very same session, so signing out anywhere ends both.
		const pageCookie = line.split(";")[0] ?? "";
		expect(pageCookie).toBe(player.cookie);
		const me = await auth.api.getSession({
			headers: new Headers({ cookie: pageCookie }),
		});
		expect(me?.session.id).toBe(player.session.id);
		expect(me?.user.id).toBe(player.user.id);
		const ctx = await auth.$context;
		const sessions = await ctx.internalAdapter.listSessions(player.user.id);
		expect(sessions).toHaveLength(1);
	});

	test("a code works once", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		const code = await codeFor(auth, player.cookie);
		const first = await openPage(auth, { code, next: "/play" });
		expect(sessionCookieOf(first, player.name)).not.toBeNull();
		const again = await openPage(auth, { code, next: "/play" });
		expect(again.status).toBe(302);
		expect(again.headers.get("location")).toBe("/play");
		expect(sessionCookieOf(again, player.name)).toBeNull();
	});

	test("a code is good for a minute only", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		const code = await codeFor(auth, player.cookie);
		setSystemTime(new Date(Date.now() + (WEB_CODE_TTL_SECONDS + 1) * 1000));
		const page = await openPage(auth, { code, next: "/play" });
		expect(page.status).toBe(302);
		expect(sessionCookieOf(page, player.name)).toBeNull();
	});

	test("a signed-out session signs nobody in", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		const code = await codeFor(auth, player.cookie);
		const ctx = await auth.$context;
		await ctx.internalAdapter.deleteSession(player.session.token);
		const page = await openPage(auth, { code, next: "/play" });
		expect(page.status).toBe(302);
		expect(sessionCookieOf(page, player.name)).toBeNull();
	});

	test("a link from another page or site signs nobody in and leaves the code unused", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		const code = await codeFor(auth, player.cookie);
		for (const site of ["cross-site", "same-site", "same-origin"]) {
			// biome-ignore lint/performance/noAwaitInLoops: each try must leave the same code unused
			const page = await openPage(
				auth,
				{ code, next: "/play" },
				{ "sec-fetch-site": site }
			);
			expect(page.status).toBe(302);
			expect(sessionCookieOf(page, player.name)).toBeNull();
		}
		const launcher = await openPage(auth, { code, next: "/play" });
		expect(sessionCookieOf(launcher, player.name)).not.toBeNull();
	});

	test("no code, a made-up code or a bad one opens the page signed out", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		const queries: Record<string, string>[] = [
			{ next: "/play" },
			{ code: "A".repeat(48), next: "/play" },
			{ code: "not a code", next: "/play" },
		];
		for (const query of queries) {
			// biome-ignore lint/performance/noAwaitInLoops: one auth instance, one request at a time
			const page = await openPage(auth, query);
			expect(page.status).toBe(302);
			expect(page.headers.get("location")).toBe("/play");
			expect(sessionCookieOf(page, player.name)).toBeNull();
		}
	});

	test("the page after the sign-in is always on this site", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		const signInTo = async (next: string) =>
			openPage(auth, { code: await codeFor(auth, player.cookie), next });
		for (const next of [
			"https://evil.example/",
			"//evil.example/",
			"/\\evil.example",
			"/\t/evil.example",
			"javascript:alert(1)",
			"",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one auth instance, one request at a time
			const page = await signInTo(next);
			expect(page.status).toBe(302);
			expect(page.headers.get("location")).toBe("/");
		}
	});

	test("only the signed-in launcher gets a code", async () => {
		const auth = createTestAuth();
		const player = await signedIn(auth);
		expect(
			(await askCode(auth, player.cookie, "https://evil.example")).status
		).toBe(403);
		// The site itself is trusted, but a script on it gets no code.
		expect((await askCode(auth, player.cookie, BASE)).status).toBe(403);
		const signedOut = await askCode(auth, "");
		expect(signedOut.status).toBe(401);
		const forged = await askCode(auth, `${player.name}=nope.nope`);
		expect(forged.status).toBe(401);
	});

	test("an in-game MOTD session gets no code", async () => {
		const auth = createTestAuth();
		const motd = await signedIn(auth, "game-motd");
		const res = await askCode(auth, motd.cookie);
		expect(res.status).toBe(403);
	});
});

describe("safeNext", () => {
	test("keeps paths on this site and turns everything else into the home page", () => {
		expect(safeNext("/play")).toBe("/play");
		expect(safeNext("/u/76561198000000000?tab=x")).toBe(
			"/u/76561198000000000?tab=x"
		);
		for (const bad of [
			undefined,
			null,
			42,
			"",
			"play",
			"//evil.example",
			"/\\evil.example",
			"/ /x",
			"/\n/x",
			"https://evil.example/",
			`/${"x".repeat(5000)}`,
		]) {
			expect(safeNext(bad)).toBe("/");
		}
	});
});

describe("openedDirectly", () => {
	const request = (site?: string) =>
		new Request(BASE, site ? { headers: { "sec-fetch-site": site } } : {});
	test("a page the launcher opened itself, or a browser without fetch metadata", () => {
		expect(openedDirectly(request("none"))).toBe(true);
		expect(openedDirectly(request())).toBe(true);
		expect(openedDirectly(request("cross-site"))).toBe(false);
		expect(openedDirectly(request("same-origin"))).toBe(false);
		expect(openedDirectly(request("same-site"))).toBe(false);
	});
});
