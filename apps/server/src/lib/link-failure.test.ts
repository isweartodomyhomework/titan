import { describe, expect, test } from "bun:test";
import { linkFailureOf } from "./link-failure";

const redirect = (location: string, status = 302) =>
	new Response(null, { headers: { location }, status });

describe("linkFailureOf (#786)", () => {
	test("reads the code Better Auth puts on a failed Discord callback", () => {
		expect(
			linkFailureOf(
				"/api/auth/callback/discord",
				redirect("https://titan.tf/settings/connections?error=state_mismatch")
			)
		).toEqual({ code: "state_mismatch", provider: "discord" });
	});

	test("keeps the description, on a relative redirect too", () => {
		expect(
			linkFailureOf(
				"/api/auth/callback/github",
				redirect(
					"/settings/connections?error=access_denied&error_description=The+user+denied"
				)
			)
		).toEqual({
			code: "access_denied",
			description: "The user denied",
			provider: "github",
		});
	});

	test("trims long values", () => {
		const failure = linkFailureOf(
			"/api/auth/callback/discord",
			redirect(
				`/x?error=${"a".repeat(100)}&error_description=${"b".repeat(300)}`
			)
		);
		expect(failure?.code).toHaveLength(64);
		expect(failure?.description).toHaveLength(200);
	});

	test("ignores successful links", () => {
		expect(
			linkFailureOf(
				"/api/auth/callback/discord",
				redirect("https://titan.tf/settings/connections")
			)
		).toBeNull();
	});

	test("ignores other routes, providers and non-redirects", () => {
		const failed = "/settings/connections?error=state_mismatch";
		expect(linkFailureOf("/api/auth/get-session", redirect(failed))).toBeNull();
		expect(
			linkFailureOf("/api/auth/callback/steam", redirect(failed))
		).toBeNull();
		expect(
			linkFailureOf(
				"/api/auth/callback/discord",
				new Response(null, { status: 200 })
			)
		).toBeNull();
		expect(
			linkFailureOf(
				"/api/auth/callback/discord",
				new Response(null, { status: 302 })
			)
		).toBeNull();
	});
});
