/**
 * Signs the launcher's titan.tf pages in with the launcher's own session
 * (#1136). Titan Launcher shows site pages in a private webview with its own
 * cookie store; this puts the launcher's session there with a real
 * `Set-Cookie` from our origin, never with the session token in a URL.
 *
 *  1. POST /api/auth/launcher/web-code (the launcher's session cookie and its
 *     `titan-desktop://auth` origin, checked by Better Auth like every POST)
 *     → `{ code }`: one-time, 60 s, bound to that session.
 *  2. The launcher opens GET /api/auth/launcher/web?code=…&next=/play in its
 *     webview. The code is used up, the same session's cookie is set and the
 *     page goes on to `next` (a path on this site only).
 *
 * The webview gets the launcher's session itself, not a new one: signing out
 * in the launcher (or on the site) ends both, and no extra sessions pile up
 * in the account's session list.
 *
 * Only the launcher asks for a code: step 1 also wants `Origin` to be exactly
 * `titan-desktop://auth`, which no web page can send. A script on a titan.tf
 * page (or any trusted web origin) cannot turn the HttpOnly session cookie
 * into a code it could carry to another browser.
 *
 * Only the launcher opens step 2: a link someone else sends (another site, a
 * chat) arrives with `Sec-Fetch-Site` other than `none` and signs nobody in,
 * so a code cannot sign a player into someone else's account behind their
 * back. A missing, used or expired code opens `next` signed out.
 */

import type { GenericEndpointContext } from "@better-auth/core";
import type { BetterAuthPlugin } from "better-auth";
import {
	APIError,
	createAuthEndpoint,
	sessionMiddleware,
} from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";
import { z } from "zod";

import { DESKTOP_APP_ORIGIN } from "../lib/origins";

export const WEB_CODE_PATH = "/launcher/web-code";
export const WEB_SIGN_IN_PATH = "/launcher/web";
const WEB_CODE_PREFIX = "launcher-web-code:";
export const WEB_CODE_TTL_SECONDS = 60;
const WEB_CODE_RE = /^[A-Za-z0-9]{48}$/;
/** Sessions limited to a few reads (the in-game MOTD) never reach a page. */
const SCOPED_SESSION = "game-motd";
const MAX_NEXT_LENGTH = 2048;

interface StoredWebCode {
	sessionToken: string;
}

export interface LauncherWebCode {
	code: string;
	expiresAt: string;
}

/**
 * Where the page goes after the sign-in: a path on this site, or the home
 * page. Never another site (`//x`, `/\x`, `https:`), so the link cannot be
 * used to send players elsewhere.
 */
export function safeNext(next: unknown): string {
	if (
		typeof next !== "string" ||
		next.length > MAX_NEXT_LENGTH ||
		!next.startsWith("/") ||
		next.startsWith("//") ||
		next.includes("\\") ||
		// Control characters and spaces: browsers drop some of them, which can
		// turn `/\t/x` into `//x`.
		[...next].some((c) => c.charCodeAt(0) <= 0x20 || c.charCodeAt(0) === 0x7f)
	) {
		return "/";
	}
	return next;
}

/**
 * Only a page the launcher opened itself (`none`) or a browser that sends no
 * fetch metadata at all may sign in; a link or form on any site may not.
 */
export function openedDirectly(request: Request | undefined): boolean {
	const site = request?.headers.get("sec-fetch-site");
	return site === null || site === undefined || site === "none";
}

function parseStored(value: string): StoredWebCode | null {
	try {
		const parsed = JSON.parse(value) as Partial<StoredWebCode>;
		return typeof parsed.sessionToken === "string" && parsed.sessionToken
			? { sessionToken: parsed.sessionToken }
			: null;
	} catch {
		return null;
	}
}

function noStore(ctx: GenericEndpointContext) {
	ctx.setHeader("cache-control", "no-store");
	ctx.setHeader("pragma", "no-cache");
	ctx.setHeader("referrer-policy", "no-referrer");
}

/** Uses up `code` and signs this browser in with its session, if any. */
async function signInWithCode(ctx: GenericEndpointContext, code: unknown) {
	if (!(typeof code === "string" && WEB_CODE_RE.test(code))) {
		return false;
	}
	const verification =
		await ctx.context.internalAdapter.consumeVerificationValue(
			`${WEB_CODE_PREFIX}${code}`
		);
	const stored = verification ? parseStored(verification.value) : null;
	if (!stored) {
		return false;
	}
	const found = await ctx.context.internalAdapter.findSession(
		stored.sessionToken
	);
	const left = found
		? Math.floor(
				(new Date(found.session.expiresAt).getTime() - Date.now()) / 1000
			)
		: 0;
	if (!found || left <= 0) {
		return false;
	}
	await setSessionCookie(ctx, found, false, { maxAge: left });
	return true;
}

export const launcherWeb = () =>
	({
		endpoints: {
			/** The launcher asks for a one-time code for its own session. */
			launcherWebCode: createAuthEndpoint(
				WEB_CODE_PATH,
				{ method: "POST", requireHeaders: true, use: [sessionMiddleware] },
				async (ctx) => {
					if (ctx.headers?.get("origin") !== DESKTOP_APP_ORIGIN) {
						throw APIError.from("FORBIDDEN", {
							code: "LAUNCHER_ONLY",
							message: "Only Titan Launcher can ask for this code",
						});
					}
					const { session } = ctx.context.session;
					if ((session as { scope?: string | null }).scope === SCOPED_SESSION) {
						throw APIError.from("FORBIDDEN", {
							code: "SCOPED_SESSION",
							message: "Sign in with Steam for full access",
						});
					}
					const code = generateRandomString(48, "a-z", "A-Z", "0-9");
					const expiresAt = new Date(Date.now() + WEB_CODE_TTL_SECONDS * 1000);
					const value: StoredWebCode = { sessionToken: session.token };
					await ctx.context.internalAdapter.createVerificationValue({
						expiresAt,
						identifier: `${WEB_CODE_PREFIX}${code}`,
						value: JSON.stringify(value),
					});
					noStore(ctx);
					const result: LauncherWebCode = {
						code,
						expiresAt: expiresAt.toISOString(),
					};
					return ctx.json(result);
				}
			),
			/** The launcher's webview trades the code for the session cookie. */
			launcherWebSignIn: createAuthEndpoint(
				WEB_SIGN_IN_PATH,
				{
					method: "GET",
					query: z.object({
						code: z.string().optional(),
						next: z.string().optional(),
					}),
					requireRequest: true,
				},
				async (ctx) => {
					const next = safeNext(ctx.query.next);
					noStore(ctx);
					if (openedDirectly(ctx.request)) {
						try {
							await signInWithCode(ctx, ctx.query.code);
						} catch (error) {
							ctx.context.logger.error("launcher web sign-in failed", error);
						}
					}
					throw ctx.redirect(next);
				}
			),
		},
		id: "launcher-web",
	}) satisfies BetterAuthPlugin;
