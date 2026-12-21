// File-length check (CONTRIBUTING.md "File length").
//
//   bun run check:lines            every tracked file in the working tree
//   bun run check:lines --fix      same, then rewrite the baseline: lower
//                                  shrunk entries, drop stale ones (never adds)
//   bun scripts/file-lines/cli.ts --staged
//                                  the Husky pre-commit hook: staged files
//                                  only; tightens and stages the baseline
//   bun scripts/file-lines/cli.ts --range FROM TO
//                                  the pre-push hook: the files the pushed
//                                  commits change, as committed at TO
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { BASELINE_PATH } from "./config";
import {
	ROOT,
	rangeFiles,
	readBaseline,
	sparseSkipped,
	stage,
	stagedFiles,
	trackedFiles,
} from "./git";
import {
	type Baseline,
	formatBaseline,
	judge,
	report,
	staleEntries,
} from "./rule";

const sameBaseline = (a: Baseline, b: Baseline) =>
	JSON.stringify(a) === JSON.stringify(b);

const writeBaseline = (baseline: Baseline) =>
	writeFileSync(join(ROOT, BASELINE_PATH), formatBaseline(baseline));

function checkStaged(): number {
	const baseline = readBaseline("index");
	const { deleted, files } = stagedFiles();
	const { next, offenders } = judge(files, deleted, baseline);
	if (offenders.length > 0) {
		console.error(report(offenders));
		return 1;
	}
	if (!sameBaseline(next, baseline)) {
		if (!sameBaseline(readBaseline("disk"), baseline)) {
			console.error(
				`${BASELINE_PATH} has unstaged edits. Stage or drop them, then commit again.`
			);
			return 1;
		}
		writeBaseline(next);
		stage(BASELINE_PATH);
		console.log(
			`${BASELINE_PATH} updated for the long files you shrank, moved or deleted.`
		);
	}
	return 0;
}

function checkAll(fix: boolean): number {
	const baseline = readBaseline("disk");
	const files = trackedFiles();
	const { next, offenders } = judge(files, [], baseline);
	const skipped = sparseSkipped();
	const stale = staleEntries(files, baseline).filter(
		(path) => !skipped.has(path)
	);
	if (fix) {
		const pruned = Object.fromEntries(
			Object.entries(next).filter(([path]) => !stale.includes(path))
		);
		if (!sameBaseline(pruned, baseline)) {
			writeBaseline(pruned);
			console.log(`${BASELINE_PATH} rewritten.`);
		}
	} else if (stale.length > 0) {
		console.error(
			[
				`${BASELINE_PATH} lists files that are gone or under the limit:`,
				...stale.map((path) => `  ${path}`),
				"Run `bun run check:lines --fix` to drop them.",
			].join("\n")
		);
	}
	if (offenders.length > 0) {
		console.error(report(offenders));
	}
	const failed = offenders.length > 0 || (!fix && stale.length > 0);
	if (!failed) {
		console.log(
			`File length OK: ${files.length} files, ${Object.keys(fix ? readBaseline("disk") : baseline).length} legacy files may only shrink.`
		);
	}
	return failed ? 1 : 0;
}

/** The files a pushed commit range changes, as committed (the pre-push hook). */
function checkRange(from: string, to: string): number {
	const { deleted, files } = rangeFiles(from, to);
	const { offenders } = judge(files, deleted, readBaseline({ commit: to }));
	if (offenders.length > 0) {
		console.error(report(offenders));
		return 1;
	}
	console.log(`File length OK: ${files.length} pushed files.`);
	return 0;
}

const argv = process.argv.slice(2).map((arg) => arg.trim());
const args = new Set(argv);
const rangeAt = argv.indexOf("--range");
let code: number;
if (rangeAt >= 0) {
	code = checkRange(argv[rangeAt + 1] ?? "HEAD~1", argv[rangeAt + 2] ?? "HEAD");
} else if (args.has("--staged")) {
	code = checkStaged();
} else {
	code = checkAll(args.has("--fix"));
}
process.exit(code);
