// titan-admin local ban fallback (#673): source pins. When the website
// cannot be reached, a ban is written to SourceMod's own list instead; a
// refusal (no right, RATE_LIMITED, BAD_IP) bans nothing, and an address is
// banned for 7 days at most, never permanently. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { ADMIN_INGAME_BAN_MAX_MINUTES } from "../../packages/game-contract/src";

const ADMIN = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting/titan-admin"
);
const read = (name: string) =>
	readFileSync(join(ADMIN, name), "utf8").replaceAll("\r\n", "\n");

const CAP_RE = /#define BAN_FALLBACK_IP_MAX_MINUTES (?<minutes>\d+)/u;
const REFUSAL_RE =
	/if \(status == TitanEvent_Rejected \|\| identity\[0\] == '\\0'\)\n\t\{\n\t\treturn;/u;
const IP_CAP_RE =
	/if \(byIp && \(minutes <= 0 \|\| minutes > BAN_FALLBACK_IP_MAX_MINUTES\)\)\n\t\{\n\t\tminutes = BAN_FALLBACK_IP_MAX_MINUTES;/u;
const BAN_IDENTITY_RE = /\bBanIdentity\(/gu;

/** Body of `header` up to the next top-level closing brace. */
function fn(source: string, header: string): string {
	const start = source.indexOf(header);
	expect(start).toBeGreaterThan(-1);
	return source.slice(start, source.indexOf("\n}\n", start));
}

describe("titan-admin local ban fallback", () => {
	const bans = read("bans.sp");
	const fallback = fn(bans, "void Bans_Fallback(");

	test("a refusal bans nothing; an address is banned for 7 days at most", () => {
		expect(Number(bans.match(CAP_RE)?.groups?.minutes)).toBe(
			ADMIN_INGAME_BAN_MAX_MINUTES
		);
		expect(fallback).toMatch(REFUSAL_RE);
		expect(fallback).toMatch(IP_CAP_RE);
	});

	test("every local ban goes through the fallback", () => {
		const calls = readdirSync(ADMIN)
			.filter((f) => f.endsWith(".sp"))
			.flatMap((f) => read(f).match(BAN_IDENTITY_RE) ?? []);
		expect(calls).toHaveLength(1);
		expect(fallback.match(BAN_IDENTITY_RE)).toHaveLength(1);
		expect(fn(bans, "public void Bans_OnBanResult(")).toContain(
			"Bans_Fallback(status, fallback, minutes, reason, actor);"
		);
	});

	test("an unconfirmed StAC SteamID is never banned locally: the fallback is the address", () => {
		const ban = fn(read("anticheat.sp"), "bool Anticheat_BanIdentity(");
		expect(ban).toContain('Anticheat_Pack(minutes, text, ip, "", ip);');
		expect(ban).not.toContain("Anticheat_Pack(minutes, text, identity");
	});

	test("reasons and staff log lines go through the address mask", () => {
		expect(fn(bans, "void Bans_Reason(")).toContain(
			"IpBans_Redact(text, maxlen);"
		);
		expect(fn(read("log.sp"), "public Action OnLogAction(")).toContain(
			"IpBans_Redact(text, sizeof(text));"
		);
	});

	test("a StAC ban the website refused is not banned on the server", () => {
		const result = fn(read("anticheat.sp"), "public void Anticheat_OnResult(");
		const refused = result.indexOf("if (status == TitanEvent_Rejected)");
		const local = result.indexOf("Bans_Fallback(");
		expect(refused).toBeGreaterThan(-1);
		expect(result.indexOf("return;", refused)).toBeLessThan(local);
	});
});
