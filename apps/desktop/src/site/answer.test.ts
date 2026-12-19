import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { abortable, toResponse } from "./answer";

const answer = (status: number, body = "") => ({
	body,
	contentType: "application/json",
	requestId: "req-1",
	retryAfter: null,
	status,
});

describe("site_api answers as a Response", () => {
	test("status, body and headers carry over, errors included", async () => {
		const ok = toResponse(answer(200, '{"items":[]}'));
		expect(ok.ok).toBe(true);
		expect(await ok.json()).toEqual({ items: [] });
		expect(ok.headers.get("x-request-id")).toBe("req-1");

		const limited = toResponse({
			...answer(429, '{"error":"slow down"}'),
			retryAfter: "3",
		});
		expect(limited.status).toBe(429);
		expect(limited.headers.get("retry-after")).toBe("3");
		expect(await limited.json()).toEqual({ error: "slow down" });
	});

	test("an answer without a body has none", async () => {
		const empty = toResponse(answer(204, "ignored"));
		expect(empty.status).toBe(204);
		expect(await empty.text()).toBe("");
	});

	test("a stopped call rejects like fetch", async () => {
		const stop = new AbortController();
		const pending = abortable(new Promise(() => undefined), stop.signal);
		stop.abort();
		await expect(pending).rejects.toBeDefined();
		expect(await abortable(Promise.resolve(1), null)).toBe(1);
	});
});

// site-modules.d.ts stands in for packages/site in the launcher's type check:
// it must say what the real files say.
const MEMBER = /^\s*(\w+)\??:/gmu;
const FEED_PROPS = /export function ActivityFeed\(\{([^}]*)\}/u;
const PROP = /(\w+)(?:\s*=[^,]*)?,/gu;
const DECLARED_PROPS = /ActivityFeed: ComponentType<\{([^}]*)\}/u;
const MARK_PROPS = /export function RoleMark\(\{([^}]*)\}/u;
const DECLARED_MARK = /RoleMark: ComponentType<\{([^}]*)\}/u;

describe("the launcher's view of packages/site", () => {
	const site = (path: string) =>
		readFileSync(
			new URL(`../../../../packages/site/src/${path}`, import.meta.url),
			"utf8"
		);
	const declared = readFileSync(
		new URL("./site-modules.d.ts", import.meta.url),
		"utf8"
	);
	const membersOf = (source: string, name: string) => {
		const body = source.match(
			new RegExp(`interface ${name} \\{([^}]*)\\}`, "u")
		)?.[1];
		return [...(body ?? "").matchAll(MEMBER)].map((m) => m[1]).sort();
	};

	test("Platform has the same members", () => {
		const real = membersOf(site("lib/platform.ts"), "Platform");
		expect(real.length).toBeGreaterThan(0);
		expect(membersOf(declared, "Platform")).toEqual(real);
	});

	test("the feed's props are the ones declared", () => {
		const feed = site("components/social/feed.tsx");
		const props = feed.match(FEED_PROPS)?.[1] ?? "";
		const real = [...props.matchAll(PROP)]
			.map((m) => m[1])
			.filter((name) => name !== "initial")
			.sort();
		const mine = declared.match(DECLARED_PROPS);
		expect(membersOf(`interface X {${mine?.[1]}}`, "X")).toEqual(real);
	});

	test("the role mark's props are the ones declared", () => {
		const mark = site("components/social/role-mark.tsx");
		const props = mark.match(MARK_PROPS)?.[1] ?? "";
		const real = [...props.matchAll(PROP)].map((m) => m[1]).sort();
		expect(real).toEqual(["className", "kind", "label"]);
		const mine = declared.match(DECLARED_MARK);
		expect(membersOf(`interface X {${mine?.[1]}}`, "X")).toEqual(real);
	});
});
