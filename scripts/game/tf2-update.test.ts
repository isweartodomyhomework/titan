// tf2-update.sh, the hourly part: an update restarts the server only when nobody is on. A player count
// that cannot be read is not "nobody".

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "bun";

const SCRIPT = resolve(import.meta.dir, "../../game/server/tf2-update.sh");

describe("tf2-update.sh, hourly", () => {
	let root: string;
	let script: string;

	beforeAll(() => {
		root = mkdtempSync(join(tmpdir(), "tf2-update-"));
		const text = readFileSync(SCRIPT, "utf8");
		const hourly = text.slice(text.indexOf("\nn=$(python3"));
		expect(hourly).toContain("systemctl restart titan-tf2");
		script = `set -u; R='${root}'; L="$R/log"; PORT=27015
say(){ echo "$*" >> "$L"; }; ver(){ echo 1; }
${hourly}`;
		mkdirSync(join(root, "bin"));
		const systemctl = join(root, "bin/systemctl");
		writeFileSync(
			systemctl,
			`#!/bin/sh\n[ "$1" = is-active ] && exit "$ACTIVE"\necho "$*" >> '${root}/restarts'\n`
		);
		chmodSync(systemctl, 0o755);
	});
	afterAll(() => rmSync(root, { recursive: true, force: true }));

	/** One round: what players.py prints ("" = no answer) and if the service runs. True = restarted. */
	function round(players: string, active = true): boolean {
		writeFileSync(
			join(root, "bin/players.py"),
			players ? `print(${players})` : "raise SystemExit(1)"
		);
		rmSync(join(root, "restarts"), { force: true });
		const result = spawnSync(["bash", "-c", script], {
			env: {
				ACTIVE: active ? "0" : "3",
				PATH: `${join(root, "bin")}:${process.env.PATH}`,
			},
		});
		expect(result.exitCode).toBe(0);
		return existsSync(join(root, "restarts"));
	}

	test("restarts with nobody on, waits with players on", () => {
		expect(round("0")).toBe(true);
		expect(round("3")).toBe(false);
	});

	test("waits when the count cannot be read, and restarts a server that stays silent", () => {
		const rounds = [1, 2, 3, 4, 5, 6].map(() => round(""));
		expect(rounds).toEqual([false, false, false, false, false, true]);
		expect(round("")).toBe(false);
	});

	test("an answer starts the count of silent rounds again", () => {
		expect(round("2")).toBe(false);
		expect(existsSync(join(root, "update.blind"))).toBe(false);
	});

	test("restarts a stopped server at once", () => {
		expect(round("", false)).toBe(true);
	});
});
