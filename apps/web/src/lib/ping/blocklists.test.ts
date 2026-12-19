/**
 * Ad and tracker blockers must let the ping test through (#942): EasyPrivacy's
 * `/ping.gif?` rule blocked the old ping file for every uBlock Origin, Brave
 * and Zen user, and the servers list said "Ping failed" for all of them.
 *
 * The matcher below reads Adblock Plus network rules the cautious way: it
 * ignores exception rules (@@) and most options, so it can only find more
 * matches than a real blocker, never fewer. Rules limited to other sites
 * (domain=) and first-party-only rules are skipped, as a blocker on titan.tf
 * skips them too. probe.test.ts keeps tracking words out of the address;
 * this checks the address against the lists themselves, as they are today.
 */
import { describe, expect, test } from "bun:test";

import { withNonce } from "./probe";
import { REGION_PING_POINTS } from "./regions";

const LISTS = {
	EasyList: [
		"https://easylist.to/easylist/easylist.txt",
		"https://ublockorigin.github.io/uAssets/thirdparties/easylist.txt",
	],
	EasyPrivacy: [
		"https://easylist.to/easylist/easyprivacy.txt",
		"https://ublockorigin.github.io/uAssets/thirdparties/easyprivacy.txt",
	],
} as const;

const COSMETIC = /##|#@#|#\?#|#\$#|#%#/;
const OPTIONS = /\$(~?[\w-]+(=[^,]*)?(,~?[\w-]+(=[^,]*)?)*)$/;
/** Options that change a request instead of blocking it, or never apply to fetch(). */
const NOT_BLOCKING =
	/(^|,)(removeparam|csp|permissions|popup|elemhide|generichide|specifichide|redirect-rule|urlskip|uritransform|replace)(=|,|$)/;
const FIRST_PARTY_ONLY = /(^|,)(first-party|1p|~third-party|~3p)(,|$)/;
const DOMAINS = /(?:^|,)(?:domain|from)=([^,]*)/;
const SPECIAL = /[.+?${}()[\]\\/|]/g;
const SITE = "titan.tf";

const literal = (c: string) => c.replace(SPECIAL, "\\$&");

function patternOf(rule: string): string {
	let re = "";
	let i = 0;
	if (rule.startsWith("||")) {
		re = "^[a-z][a-z0-9+.-]*://([^/?#]*\\.)?";
		i = 2;
	} else if (rule.startsWith("|")) {
		re = "^";
		i = 1;
	}
	for (; i < rule.length; i += 1) {
		const c = rule[i] ?? "";
		if (c === "*") {
			re += ".*";
		} else if (c === "^") {
			re += "(?:[^\\w\\-.%]|$)";
		} else if (c === "|" && i === rule.length - 1) {
			re += "$";
		} else {
			re += literal(c);
		}
	}
	return re;
}

function appliesOnSite(options: string): boolean {
	if (NOT_BLOCKING.test(options) || FIRST_PARTY_ONLY.test(options)) {
		return false;
	}
	const domains = DOMAINS.exec(options)?.[1];
	const only = (domains ?? "")
		.split("|")
		.filter((d) => d && !d.startsWith("~"));
	return only.length === 0 || only.includes(SITE);
}

/** One blocking network rule as a RegExp, or null for anything else. */
function compileRule(line: string): RegExp | null {
	let rule = line.trim();
	if (
		!rule ||
		rule.startsWith("!") ||
		rule.startsWith("[") ||
		rule.startsWith("@@") ||
		COSMETIC.test(rule)
	) {
		return null;
	}
	const isRegex = rule.length > 2 && rule.startsWith("/") && rule.endsWith("/");
	if (!isRegex) {
		const m = OPTIONS.exec(rule);
		if (m) {
			if (!appliesOnSite(m[1] ?? "")) {
				return null;
			}
			rule = rule.slice(0, m.index);
		}
	}
	if (!rule || rule === "*") {
		return null;
	}
	try {
		return new RegExp(isRegex ? rule.slice(1, -1) : patternOf(rule), "i");
	} catch {
		return null;
	}
}

const rulesOf = (text: string) =>
	text.split("\n").flatMap((line) => {
		const re = compileRule(line);
		return re ? [{ line: line.trim(), re }] : [];
	});

/** The list from its first mirror that answers, or null when none does. */
async function download(urls: readonly string[]): Promise<string | null> {
	for (const url of urls) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: mirrors are tried one after another
			const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
			const text = res.ok ? await res.text() : "";
			if (text.includes("[Adblock Plus")) {
				return text;
			}
		} catch {
			// try the next mirror
		}
	}
	return null;
}

/** Every address the ping test calls, with the per-try nonce it adds. */
const probeUrls = () =>
	Object.values(REGION_PING_POINTS).flatMap((p) => [
		p.target,
		withNonce(p.target),
	]);

describe("ping addresses and blockers (#942)", () => {
	test("the matcher catches the rule that broke the old ping file", () => {
		const rules = rulesOf(
			"/ping.gif?\n@@||example.com^\n##.ad\n*.gif$domain=other.example,image"
		);
		const old = "https://titanpingeu.z1.web.core.windows.net/ping.gif?t=abc123";
		expect(rules.some((r) => r.re.test(old))).toBe(true);
		expect(rules).toHaveLength(1);
	});

	for (const [name, mirrors] of Object.entries(LISTS)) {
		test(`no rule in the current ${name} blocks a ping address`, async () => {
			const text = await download(mirrors);
			if (!text) {
				console.warn(`${name}: no mirror answered, list check skipped`);
				return;
			}
			const rules = rulesOf(text);
			expect(rules.length).toBeGreaterThan(1000);
			const hits = probeUrls().flatMap((url) =>
				rules.filter((r) => r.re.test(url)).map((r) => `${url} <- ${r.line}`)
			);
			expect(hits).toEqual([]);
		}, 60_000);
	}
});
