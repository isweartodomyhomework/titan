// tf2-update.sh, the 5-minute part (titantf/titan#940): an update restarts an empty server at once. With
// players on (or a count that cannot be read) it writes the pending file that titan-server warns from, and
// restarts itself only 2 min after that file's deadline. srcds' "master server requests restart" line counts
// as an update even when Steam's check still says current.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "bun";

const SERVER = resolve(import.meta.dir, "../../game/server");
const SCRIPT = join(SERVER, "tf2-update.sh");
const text = readFileSync(SCRIPT, "utf8");

describe("tf2-update.sh, every 5 min", () => {
	let root: string;
	let script: string;
	const pending = () => join(root, "tf2-update.pending");
	const restarted = () => join(root, "tf2-update.restarted");

	beforeAll(() => {
		root = mkdtempSync(join(tmpdir(), "tf2-update-"));
		const timer = text.slice(text.indexOf("\nnow=$(date +%s)"));
		expect(timer).toContain("systemctl restart titan-tf2");
		const vars = text.slice(text.indexOf("\nP="), text.indexOf("\nsay(){"));
		script = `set -u; R='${root}'; L="$R/log"; PORT=27015${vars.replaceAll("$R", root)}
say(){ echo "$*" >> "$L"; }; ver(){ echo 1; }
${timer}`;
		mkdirSync(join(root, "bin"));
		const stub = (name: string, body: string) => {
			const file = join(root, "bin", name);
			writeFileSync(file, `#!/bin/sh\n${body}\n`);
			chmodSync(file, 0o755);
		};
		stub(
			"systemctl",
			`case "$1" in is-active) exit "$ACTIVE";; show) echo "$INV";; *) echo "$*" >> '${root}/restarts';; esac`
		);
		stub("curl", 'echo "{}"');
		stub("jq", 'echo "$UP"');
		stub("journalctl", 'printf "%s\\n" "$JOURNAL"');
	});
	afterAll(() => rmSync(root, { recursive: true, force: true }));
	beforeEach(() => {
		rmSync(pending(), { force: true });
		rmSync(restarted(), { force: true });
		rmSync(join(root, "log"), { force: true });
	});

	type Round = { players?: string; up?: string; active?: boolean; journal?: string };
	/** One timer run. True = the server was restarted. */
	function round({ players = "0", up = "false", active = true, journal = "" }: Round): boolean {
		writeFileSync(
			join(root, "bin/players.py"),
			players ? `print(${players})` : "raise SystemExit(1)"
		);
		rmSync(join(root, "restarts"), { force: true });
		const result = spawnSync(["bash", "-c", script], {
			env: {
				ACTIVE: active ? "0" : "3",
				INV: "abc123",
				JOURNAL: journal,
				UP: up,
				PATH: `${join(root, "bin")}:${process.env.PATH}`,
			},
		});
		expect(result.stderr.toString()).toBe("");
		expect(result.exitCode).toBe(0);
		return existsSync(join(root, "restarts"));
	}
	const now = () => Math.floor(Date.now() / 1000);
	const log = () => readFileSync(join(root, "log"), "utf8");

	test("current build: nothing happens, an old pending file goes", () => {
		writeFileSync(pending(), `${now() + 600}\n`);
		expect(round({ up: "true", players: "5" })).toBe(false);
		expect(existsSync(pending())).toBe(false);
		expect(log()).toContain("update cancelled");
	});

	test("a failed Steam check does nothing", () => {
		expect(round({ up: "null" })).toBe(false);
		expect(existsSync(pending())).toBe(false);
		expect(log()).toContain("steam check failed");
	});

	test("new build and nobody on: restarts at once", () => {
		expect(round({ players: "0" })).toBe(true);
		expect(existsSync(pending())).toBe(false);
	});

	test("new build with players on: pending file 15 min out, readable by the game, no restart", () => {
		expect(round({ players: "3" })).toBe(false);
		const deadline = Number(readFileSync(pending(), "utf8").trim());
		expect(Math.abs(deadline - (now() + 900))).toBeLessThan(5);
		expect(statSync(pending()).mode & 0o777).toBe(0o644);
		expect(log()).toContain("3 players on: players warned");
		// the next rounds keep the same deadline
		expect(round({ players: "3" })).toBe(false);
		expect(Number(readFileSync(pending(), "utf8").trim())).toBe(deadline);
	});

	test("restarts 2 min after the deadline even with players on", () => {
		writeFileSync(pending(), `${now() - 60}\n`);
		expect(round({ players: "4" })).toBe(false);
		writeFileSync(pending(), `${now() - 121}\n`);
		expect(round({ players: "4" })).toBe(true);
		expect(existsSync(pending())).toBe(false);
		expect(log()).toContain("update deadline passed");
	});

	test("an unknown count gets the warned window; a stopped server restarts at once", () => {
		expect(round({ players: "" })).toBe(false);
		expect(existsSync(pending())).toBe(true);
		rmSync(pending());
		expect(round({ players: "", active: false })).toBe(true);
	});

	test("the master server's restart line counts even when Steam says current", () => {
		const journal = "Your server needs to be restarted in order to receive the latest update.";
		expect(round({ up: "true", players: "2", journal })).toBe(false);
		expect(existsSync(pending())).toBe(true);
		expect(log()).toContain("the master server asks for a restart");
		rmSync(pending());
		expect(round({ up: "true", players: "0", journal: "MasterRequestRestart" })).toBe(true);
	});

	test("still out of date soon after an update restart: no new window, waits for an empty server", () => {
		writeFileSync(restarted(), `${now() - 600}\n`);
		expect(round({ players: "6" })).toBe(false);
		expect(existsSync(pending())).toBe(false);
		expect(log()).toContain("after an update restart");
		expect(round({ players: "0" })).toBe(true);
		writeFileSync(restarted(), `${now() - 2701}\n`);
		expect(round({ players: "6" })).toBe(false);
		expect(existsSync(pending())).toBe(true);
	});
});

describe("tf2-update.sh --boot and the timer", () => {
	test("--boot clears the pending file and notes the update restart before updating", () => {
		const boot = text.slice(text.indexOf('= "--boot"'));
		const head = boot.slice(0, boot.indexOf("\n  b=$(ver)"));
		expect(head).toContain('[ -e "$P" ] && date +%s > "$F"; rm -f "$P"');
	});

	test("the timer runs every 5 minutes", () => {
		const units = readFileSync(join(SERVER, "setup-systemd.sh"), "utf8");
		const timer = units.slice(units.indexOf("unit titan-tf2-update.timer"));
		expect(timer).toContain("OnUnitActiveSec=5min");
		expect(timer).toContain("AccuracySec=30s");
	});
});
