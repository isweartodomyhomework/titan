// The SSRF guard of link previews (#237). First the address rules alone (no
// network), then the guarded fetch against a local plain-http server: made-up
// host names resolve to 127.0.0.1 (the only "public" address here) or to
// private ones, and the port rule is lifted for the test server only, so
// every redirect is checked by the production rules otherwise.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import http from "node:http";
import type { AddressInfo } from "node:net";

import { FeedFetchError } from "../news/errors";
import { type FetchDeps, guardedFetch } from "../news/fetch";
import { isPublicAddress } from "../news/net-guard";
import { assertLinkFetchable, parseLinkUrl } from "./guard";
import { linkFetchDeps } from "./index";

const codeOf = (fn: () => unknown): string | null => {
	try {
		fn();
		return null;
	} catch (error) {
		return error instanceof FeedFetchError ? error.code : "OTHER";
	}
};

describe("parseLinkUrl", () => {
	test.each([
		"http://example.com/",
		"https://example.com/a?b=c#d",
		"http://example.com:80/",
		"https://example.com:443/",
		"https://titan.tf/maps",
		"https://8.8.8.8/",
		"https://[2606:4700::1111]/",
	])("%s may be read", (raw) => {
		expect(codeOf(() => parseLinkUrl(raw))).toBeNull();
	});

	test.each([
		["ftp://example.com/", "BAD_ADDRESS"],
		["file:///etc/passwd", "BAD_ADDRESS"],
		["javascript:alert(1)", "BAD_ADDRESS"],
		["gopher://example.com/", "BAD_ADDRESS"],
		["https://example.com:8443/", "BAD_ADDRESS"],
		["http://example.com:8080/", "BAD_ADDRESS"],
		["http://example.com:22/", "BAD_ADDRESS"],
		["https://user:pw@example.com/", "BAD_ADDRESS"],
		["not a url", "BAD_ADDRESS"],
		["http://127.0.0.1/", "PRIVATE_ADDRESS"],
		["http://10.0.0.8/", "PRIVATE_ADDRESS"],
		["http://172.16.4.4/", "PRIVATE_ADDRESS"],
		["http://192.168.0.1/", "PRIVATE_ADDRESS"],
		["http://100.64.0.1/", "PRIVATE_ADDRESS"],
		["http://169.254.169.254/latest/meta-data/", "PRIVATE_ADDRESS"],
		["http://224.0.0.1/", "PRIVATE_ADDRESS"],
		["http://0.0.0.0/", "PRIVATE_ADDRESS"],
		["http://[::1]/", "PRIVATE_ADDRESS"],
		["http://[fe80::1]/", "PRIVATE_ADDRESS"],
		["http://[fd00::1]/", "PRIVATE_ADDRESS"],
		["http://[ff02::1]/", "PRIVATE_ADDRESS"],
		["http://[::ffff:10.0.0.1]/", "PRIVATE_ADDRESS"],
		["http://[::ffff:169.254.169.254]/", "PRIVATE_ADDRESS"],
		["http://2130706433/", "PRIVATE_ADDRESS"],
		["http://0x7f.1/", "PRIVATE_ADDRESS"],
		["http://localhost/", "PRIVATE_ADDRESS"],
		["http://metadata/computeMetadata/v1/", "PRIVATE_ADDRESS"],
	])("%s is refused (%s)", (raw, code) => {
		expect(codeOf(() => parseLinkUrl(raw))).toBe(code);
	});

	test("production deps check every answer against the public list", () => {
		expect(linkFetchDeps.checkUrl).toBe(assertLinkFetchable);
		expect(linkFetchDeps.isAllowedAddress).toBe(isPublicAddress);
	});
});

const HOSTS: Record<string, string[]> = {
	"cgnat.test": ["100.64.1.1"],
	"meta.test": ["169.254.169.254"],
	"mixed.test": ["127.0.0.1", "10.0.0.1"],
	"page.test": ["127.0.0.1"],
	"v6.test": ["fe80::1"],
};

let server: http.Server;
let port = 0;

/** The production rules, with the test server's port taken as 80. */
const deps: FetchDeps = {
	checkUrl: (url) => {
		const probe = new URL(url.href);
		if (probe.port === String(port)) {
			probe.port = "";
		}
		assertLinkFetchable(probe);
	},
	// The production list, plus the test server itself.
	isAllowedAddress: (ip) => ip === "127.0.0.1" || isPublicAddress(ip),
	resolve: (host) => {
		const answers = HOSTS[host];
		if (!answers) {
			return Promise.reject(
				Object.assign(new Error("nope"), { code: "ENOTFOUND" })
			);
		}
		return Promise.resolve(
			answers.map((address) => ({
				address,
				family: address.includes(":") ? 6 : 4,
			}))
		);
	},
};

const HEAD = "<html><head><title>Hi</title></head>";

beforeAll(async () => {
	server = http.createServer((req, res) => {
		const path = req.url ?? "/";
		if (path === "/page") {
			res.writeHead(200, { "content-type": "text/html" });
			res.end(`${HEAD}<body>${"x".repeat(50_000)}</body></html>`);
		} else if (path === "/huge") {
			res.writeHead(200, {
				"content-length": "200000",
				"content-type": "text/html",
			});
			res.end("y".repeat(200_000));
		} else if (path.startsWith("/to/")) {
			res.writeHead(302, { location: decodeURIComponent(path.slice(4)) });
			res.end();
		} else if (path === "/loop") {
			res.writeHead(301, { location: "/loop" });
			res.end();
		} else {
			res.writeHead(404);
			res.end();
		}
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	({ port } = server.address() as AddressInfo);
});

afterAll(() => {
	server.closeAllConnections();
	server.close();
});

const at = (host: string, path: string) => `http://${host}:${port}${path}`;

const get = (url: string, extra: { truncate?: boolean; until?: string } = {}) =>
	guardedFetch(
		{
			accept: "text/html",
			maxBytes: 10_000,
			timeoutMs: 2000,
			url,
			...extra,
		},
		deps
	);

async function failureCode(promise: Promise<unknown>): Promise<string> {
	try {
		await promise;
	} catch (error) {
		if (error instanceof FeedFetchError) {
			return error.code;
		}
		throw error;
	}
	throw new Error("expected a failure");
}

describe("link preview fetch", () => {
	test("reads only the head of a page", async () => {
		const result = await get(at("page.test", "/page"), {
			truncate: true,
			until: "</HEAD>",
		});
		expect(result.notModified).toBe(false);
		if (!result.notModified) {
			expect(result.body.toString()).toBe(HEAD);
		}
	});

	test("keeps the first bytes of a page larger than the cap", async () => {
		const result = await get(at("page.test", "/huge"), { truncate: true });
		if (result.notModified) {
			throw new Error("expected a body");
		}
		expect(result.body.length).toBe(10_000);
	});

	test("without truncate the cap still refuses", async () => {
		expect(await failureCode(get(at("page.test", "/huge")))).toBe("TOO_LARGE");
	});

	test.each([
		["the metadata address", "meta.test", "PRIVATE_ADDRESS"],
		["a CGNAT address", "cgnat.test", "PRIVATE_ADDRESS"],
		["a link-local IPv6 address", "v6.test", "PRIVATE_ADDRESS"],
		["a name with one private answer", "mixed.test", "PRIVATE_ADDRESS"],
	])("refuses a host name that resolves to %s", async (_label, host, code) => {
		expect(await failureCode(get(at(host, "/page")))).toBe(code);
	});

	test.each([
		["the metadata host", () => at("meta.test", "/page")],
		["a loopback IP", () => at("127.0.0.1", "/page")],
		["the metadata IP", () => "http://169.254.169.254/latest/meta-data/"],
		["an IPv6 loopback", () => "http://[::1]/"],
		["a mapped private IPv6", () => "http://[::ffff:192.168.1.1]/"],
		["another port", () => "http://page.test:8080/"],
		["another scheme", () => "ftp://page.test/"],
	])("checks every redirect again: %s", async (_label, target) => {
		const code = await failureCode(
			get(at("page.test", `/to/${encodeURIComponent(target())}`))
		);
		expect(["PRIVATE_ADDRESS", "BAD_ADDRESS"]).toContain(code);
	});

	test("follows a redirect to a public page", async () => {
		const result = await get(
			at("page.test", `/to/${encodeURIComponent(at("page.test", "/page"))}`),
			{ truncate: true, until: "</head>" }
		);
		expect(result.notModified ? "" : result.body.toString()).toBe(HEAD);
	});

	test("stops after 3 redirects", async () => {
		expect(await failureCode(get(at("page.test", "/loop")))).toBe("HTTP_ERROR");
	});
});
