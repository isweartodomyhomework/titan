// bun test packages/auth/src/plugins
// Steam sign-in to the portable launcher's loopback callback (#961,
// RFC 8252 §7.3): `http://127.0.0.1:<port>/auth`, only with an S256 code
// challenge. In-memory Better Auth, Steam's check faked.
import { describe, expect, test } from "bun:test";

import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";

import {
	nativeRedirectGuard,
	pkceChallenge,
	STEAM_OPENID_ENDPOINT,
	steam,
} from "./steam";
import { isLoopbackCallback } from "./steam-loopback";

const BASE = "http://localhost:3000";
const STEAM_ID = "76561198000000001";
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const LOOPBACK = "http://127.0.0.1:49152/auth";
const LOOPBACK_CALLBACK = `${LOOPBACK}?state=0123456789abcdef`;
const DESKTOP_CALLBACK = "titan-desktop://auth?state=0123456789abcdef";
const CODE_RE = /^[A-Za-z0-9]{48}$/;
const CONTINUE_LINK_RE = /<a class="go" href="([^"]+)"/;
const CANCEL_LINK_RE = /<a class="no" href="([^"]+)"/;
const REFRESH_RE = /<meta http-equiv="refresh" content="1;url=([^"]+)">/;
const CHALLENGE = pkceChallenge(VERIFIER);
const S256 = { codeChallenge: CHALLENGE, codeChallengeMethod: "S256" };

const fakeSteam = (async () =>
	new Response(
		"ns:http://specs.openid.net/auth/2.0\nis_valid:true\n"
	)) as unknown as typeof fetch;

function createTestAuth() {
	return betterAuth({
		baseURL: BASE,
		database: memoryAdapter({
			account: [],
			session: [],
			user: [],
			verification: [],
		}),
		plugins: [steam({ fetch: fakeSteam }), nativeRedirectGuard()],
		secret: "test-secret-test-secret-test-secret",
		trustedOrigins: ["titan-desktop://auth", "hype://"],
		user: {
			additionalFields: {
				steamId: { input: false, required: false, type: "string" },
			},
		},
	});
}

type Auth = ReturnType<typeof createTestAuth>;

const cookiesOf = (res: Response) =>
	res.headers
		.getSetCookie()
		.map((c) => c.split(";")[0])
		.join("; ");

/** The first match of `re` in a page, with `&amp;` turned back into `&`. */
const linkIn = (html: string, re: RegExp) =>
	(re.exec(html)?.[1] ?? "").replaceAll("&amp;", "&");

/** sign-in, Steam, callback; returns the callback's response. */
async function signIn(auth: Auth, query: Record<string, string>) {
	const start = await auth.handler(
		new Request(`${BASE}/api/auth/steam/sign-in?${new URLSearchParams(query)}`)
	);
	if (start.status !== 302) {
		return start;
	}
	const steamUrl = new URL(start.headers.get("location") ?? "");
	const returnTo = steamUrl.searchParams.get("openid.return_to") ?? "";
	const claimed = `https://steamcommunity.com/openid/id/${STEAM_ID}`;
	const callback = new URL(returnTo);
	for (const [key, value] of Object.entries({
		"openid.assoc_handle": "1",
		"openid.claimed_id": claimed,
		"openid.identity": claimed,
		"openid.mode": "id_res",
		"openid.ns": "http://specs.openid.net/auth/2.0",
		"openid.op_endpoint": STEAM_OPENID_ENDPOINT,
		"openid.response_nonce": "n",
		"openid.return_to": returnTo,
		"openid.sig": "s",
		"openid.signed":
			"signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
	})) {
		callback.searchParams.set(key, value);
	}
	return auth.handler(
		new Request(callback.toString(), { headers: { cookie: cookiesOf(start) } })
	);
}

/** A loopback sign-in as the portable launcher starts it. */
const loopbackSignIn = (auth: Auth) =>
	signIn(auth, { callbackURL: LOOPBACK_CALLBACK, ...S256 });

const exchange = (auth: Auth, code: string) =>
	auth.handler(
		new Request(`${BASE}/api/auth/steam/desktop/exchange`, {
			body: JSON.stringify({ code, codeVerifier: VERIFIER }),
			headers: {
				"content-type": "application/json",
				origin: "titan-desktop://auth",
			},
			method: "POST",
		})
	);

const errorCode = async (res: Response) =>
	((await res.json()) as { code?: string }).code;

describe("isLoopbackCallback", () => {
	test("only http://127.0.0.1:<1024-65535>/auth with a plain query", () => {
		for (const url of [
			LOOPBACK,
			LOOPBACK_CALLBACK,
			"http://127.0.0.1:1024/auth",
			"http://127.0.0.1:65535/auth?state=a_b-c.d~e",
		]) {
			expect(isLoopbackCallback(url)).toBe(true);
		}
		for (const url of [
			"http://127.0.0.1:1023/auth",
			"http://127.0.0.1:65536/auth",
			"http://127.0.0.1:80/auth",
			"http://127.0.0.1:049152/auth",
			"http://127.0.0.1/auth",
			"https://127.0.0.1:49152/auth",
			"http://localhost:49152/auth",
			"http://127.1:49152/auth",
			"http://2130706433:49152/auth",
			"http://[::1]:49152/auth",
			"http://127.0.0.1.example.com:49152/auth",
			"http://user@127.0.0.1:49152/auth",
			"http://127.0.0.1:49152@example.com/auth",
			"http://127.0.0.1:49152/",
			"http://127.0.0.1:49152/auth/x",
			"http://127.0.0.1:49152/AUTH",
			"http://127.0.0.1:49152/auth#x",
			"http://127.0.0.1:49152/auth?next=/x",
			"titan-desktop://auth",
		]) {
			expect(isLoopbackCallback(url)).toBe(false);
		}
	});
});

describe("loopback sign-in", () => {
	test("with S256 the confirm page hands a code to the port", async () => {
		const auth = createTestAuth();
		const res = await loopbackSignIn(auth);
		expect(res.status).toBe(200);
		// No silent redirect: any local app could hold the port.
		expect(res.headers.get("location")).toBeNull();
		expect(cookiesOf(res)).not.toContain("session_token");
		const html = await res.text();
		expect(html).toContain("Sign in to Titan Launcher?");
		const target = new URL(linkIn(html, CONTINUE_LINK_RE));
		expect(`${target.origin}${target.pathname}`).toBe(LOOPBACK);
		expect(target.searchParams.get("state")).toBe("0123456789abcdef");
		const code = target.searchParams.get("code") ?? "";
		expect(code).toMatch(CODE_RE);

		const ok = await exchange(auth, code);
		expect(ok.status).toBe(200);
		expect(cookiesOf(ok)).toContain(".session_token=");
	});

	test("no challenge, or a challenge without S256: 400", async () => {
		const auth = createTestAuth();
		const queries: Record<string, string>[] = [
			{ callbackURL: LOOPBACK_CALLBACK },
			{ callbackURL: LOOPBACK, codeChallenge: CHALLENGE },
			// A loopback error URL alone needs the challenge too.
			{ callbackURL: "/", errorCallbackURL: LOOPBACK },
		];
		for (const query of queries) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential sign-ins share one auth instance
			const res = await signIn(auth, query);
			expect(res.status).toBe(400);
			expect(await errorCode(res)).toBe("CODE_CHALLENGE_REQUIRED");
		}
	});

	test("the plain method is refused", async () => {
		const auth = createTestAuth();
		const res = await signIn(auth, {
			callbackURL: LOOPBACK_CALLBACK,
			codeChallenge: CHALLENGE,
			codeChallengeMethod: "plain",
		});
		expect(res.status).toBe(400);
	});

	test("any other host, port or path is refused, even with S256", async () => {
		const auth = createTestAuth();
		for (const callbackURL of [
			"http://localhost:49152/auth",
			"http://127.1:49152/auth",
			"http://127.0.0.1:80/auth",
			"https://127.0.0.1:49152/auth",
			"http://127.0.0.1:49152/callback",
			"http://user@127.0.0.1:49152/auth",
			"http://evil.example:49152/auth",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential sign-ins share one auth instance
			const res = await signIn(auth, { callbackURL, ...S256 });
			expect(res.status).toBe(403);
			expect(await errorCode(res)).toBe("INVALID_CALLBACK_URL");
		}
	});

	test("Cancel voids the code and tells the launcher at its port", async () => {
		const auth = createTestAuth();
		const page = await (await loopbackSignIn(auth)).text();
		const target = new URL(linkIn(page, CONTINUE_LINK_RE));
		const code = target.searchParams.get("code") ?? "";
		const cancel = await auth.handler(
			new Request(linkIn(page, CANCEL_LINK_RE))
		);
		const refresh = linkIn(await cancel.text(), REFRESH_RE);
		expect(refresh).toBe(`${LOOPBACK_CALLBACK}&error=access_denied`);
		expect((await exchange(auth, code)).status).toBe(401);
	});

	test("the titan-desktop:// deep link works as before", async () => {
		const auth = createTestAuth();
		const bare = await signIn(auth, { callbackURL: DESKTOP_CALLBACK });
		expect(bare.status).toBe(400);
		const res = await signIn(auth, { callbackURL: DESKTOP_CALLBACK, ...S256 });
		const href = linkIn(await res.text(), CONTINUE_LINK_RE);
		expect(href.startsWith(`${DESKTOP_CALLBACK}&code=`)).toBe(true);
	});
});
