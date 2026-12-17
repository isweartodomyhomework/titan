// Every challenge of a season pack (services/challenges/season-pack.ts) can go
// up in game: its counter is a LAW code that a titan plugin sends. Smissmas
// 2026 shipped with `play_time`, which nothing sent, so nobody could finish
// "Home for the Holidays" and get the year of Titan+ (#726).
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { SeasonPack } from "../../apps/server/src/services/challenges/season-pack";

const SCRIPTING = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting"
);
const DEFINE = /^#define (?<name>LAW_[A-Z0-9_]+) "(?<value>[a-z0-9_]+)"/gmu;
const COMMENT = /\/\*[\s\S]*?\*\/|\/\/.*/gu;
const CONSTANT = /\bLAW_[A-Z0-9_]+\b/gu;
/** Any call that sends progress: Law_Fire, Law_FireAll or Law_Progress. */
const SENDING_CALL = /\bLaw_(?:Fire|FireAll|Progress)\([^;]*/gu;

/** Plugin source without its comments: a code named in a comment is not sent. */
const source = (path: string) =>
	readFileSync(join(SCRIPTING, path), "utf8").replace(COMMENT, "");

/** `LAW_*` constant -> the code it sends. */
const codes = new Map(
	[...source("include/titan/law/codes.inc").matchAll(DEFINE)].map((m) => [
		m[1],
		m[2],
	])
);

/** The codes titan plugins send. titan-law also picks some into a variable first. */
const sent = new Set(
	readdirSync(SCRIPTING, { recursive: true })
		.map((file) => String(file).replaceAll("\\", "/"))
		.filter((file) => file.startsWith("titan-") && file.endsWith(".sp"))
		.flatMap((file) => {
			const text = source(file);
			const sending = file.startsWith("titan-law/")
				? text
				: (text.match(SENDING_CALL) ?? []).join("\n");
			return sending.match(CONSTANT) ?? [];
		})
		.map((constant) => codes.get(constant))
);

const packs = Object.values(
	await import("../../apps/server/src/services/challenges/season-pack")
).filter(
	(value): value is SeasonPack =>
		typeof value === "object" && "challenges" in value
);

test("every season challenge uses a counter a plugin sends", () => {
	expect(packs.length).toBeGreaterThan(0);
	const dead = packs.flatMap((pack) =>
		pack.challenges
			.filter((challenge) => !sent.has(challenge.module))
			.map(
				(challenge) => `${pack.name}: ${challenge.name} (${challenge.module})`
			)
	);
	expect(dead).toEqual([]);
});

test("the check itself sees a code nothing sends", () => {
	expect(sent.has("kill")).toBe(true);
	expect(sent.has("collect_item")).toBe(true);
	expect([...codes.values()]).toContain("spend_credits");
	expect(sent.has("spend_credits")).toBe(false);
});

test("the timer counters are sent: play time, distance on the ground and in the air", () => {
	// Weekly and class challenges count `distance` (#727); before titan-law sent
	// it, only a push_payload event field had that name.
	for (const code of ["play_time", "distance", "distance_air"]) {
		expect(sent.has(code)).toBe(true);
	}
});
