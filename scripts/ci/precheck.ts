#!/usr/bin/env bun
// Fast pre-push check (the Husky pre-push hook): the usual causes of a red
// main, on what this push changes. Biome on the changed files, the file
// length rule, and the type check of the touched packages and their
// dependents (turbo-cached). Seconds, not a CI run; CI still runs everything.
//
//   bun run check:push                    all three
//   PRECHECK_TYPES=0 bun run check:push   Biome and file length only
//   HUSKY=0 git push                    skip the hook (red-main fixes only)
import { existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "bun";

const ROOT = join(import.meta.dir, "..", "..");
const LINTED = /\.(?:[cm]?[jt]sx?|jsonc?|css)$/;
// Above this many files Biome checks the whole repository instead (the
// Windows command line holds about 32k characters).
const MAX_FILE_ARGS = 200;

function git(args: string[]): string {
	const out = spawnSync(["git", ...args], { cwd: ROOT, stderr: "ignore" });
	return out.exitCode === 0 ? out.stdout.toString().trim() : "";
}

function changedSince(from: string): string[] {
	const out = git(["diff", "--name-only", "--diff-filter=d", from, "HEAD"]);
	const paths = out.split("\n").filter((path) => path !== "");
	return paths.filter((path) => existsSync(join(ROOT, path)));
}

function step(label: string, cmd: string[]): boolean {
	const started = performance.now();
	const { exitCode } = spawnSync(cmd, {
		cwd: ROOT,
		stderr: "inherit",
		stdout: "inherit",
	});
	const seconds = ((performance.now() - started) / 1000).toFixed(1);
	console.log(`${exitCode === 0 ? "ok" : "FAILED"}: ${label} (${seconds} s)`);
	return exitCode === 0;
}

const base = git(["merge-base", "HEAD", "origin/main"]) || "HEAD~1";
const files = changedSince(base);
const linted = files.filter((path) => LINTED.test(path));
const results: boolean[] = [];

if (linted.length > 0) {
	const args = linted.length > MAX_FILE_ARGS ? [] : linted;
	const cmd = ["bun", "x", "ultracite", "check", ...args];
	results.push(step(`Biome, ${linted.length} changed files`, cmd));
}

results.push(step("File length", ["bun", "scripts/file-lines/cli.ts"]));

if (files.length > 0 && process.env.PRECHECK_TYPES !== "0") {
	const filter = `--filter=...[${base}]`;
	const cmd = ["bunx", "turbo", "run", "check-types", filter];
	results.push(step("Type check of the touched packages", cmd));
}

if (results.includes(false)) {
	console.error(
		"precheck failed: fix it before pushing (`bun run fix` fixes most Biome errors)."
	);
	process.exit(1);
}
