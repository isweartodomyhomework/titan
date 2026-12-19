// Mongoose 9 deprecates the `new` option of findOneAndUpdate(),
// findByIdAndUpdate() and findOneAndReplace(): every call that passes it
// prints a plain-text "[MONGOOSE] Warning" line into the JSON api log
// (titan #831). Use `returnDocument: "after"` (or "before") instead.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = [
	join(import.meta.dir),
	join(import.meta.dir, "..", "..", "..", "packages", "db", "src"),
];

/** `{ new: true` or `, new: false` in an options object. */
const NEW_OPTION_RE = /[{,]\s*new:\s*(?:true|false)\b/u;

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { recursive: true, withFileTypes: true })
		.filter(
			(entry) =>
				entry.isFile() &&
				entry.name.endsWith(".ts") &&
				!entry.parentPath.includes("node_modules")
		)
		.map((entry) => join(entry.parentPath, entry.name))
		.filter((file) => file !== import.meta.path);
}

function findNewOption(source: string): number[] {
	return source
		.split("\n")
		.flatMap((line, index) => (NEW_OPTION_RE.test(line) ? [index + 1] : []));
}

describe("mongoose query options", () => {
	test("the pattern finds the deprecated option and nothing else", () => {
		expect(findNewOption("m.findOneAndUpdate(f, u, { new: true });")).toEqual([
			1,
		]);
		expect(findNewOption("{ upsert: true, new: false }")).toEqual([1]);
		expect(
			findNewOption('m.findOneAndUpdate(f, u, { returnDocument: "after" });')
		).toEqual([]);
		expect(findNewOption("return { loggedIn, new: joined };")).toEqual([]);
	});

	test('no server or db source passes `new` (use returnDocument: "after")', () => {
		const offenders = ROOTS.flatMap((root) =>
			sourceFiles(root).flatMap((file) =>
				findNewOption(readFileSync(file, "utf8")).map(
					(line) => `${relative(join(import.meta.dir, ".."), file)}:${line}`
				)
			)
		);
		expect(offenders).toEqual([]);
	});
});
