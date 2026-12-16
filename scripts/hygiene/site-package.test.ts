// packages/site holds the website's pages that Titan Desktop draws too
// (#677). The website reaches them through `@/`, which looks in apps/web/src
// first and in packages/site/src second; packages/site looks the other way
// round. A file at the same path in both folders would make `@/` pick a
// different file depending on who imports it, so the two folders never share
// a path (extensions ignored: `x.ts` and `x.tsx` are the same import).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const WEB_SRC = join(ROOT, "apps/web/src");
const SITE_SRC = join(ROOT, "packages/site/src");
const MODULE = /\.(?:ts|tsx|js|jsx|mts|css)$/;
const IMPORT_AT = /(?:from |import\()"@\/([^"]+)"/g;

const modules = (root: string, dir = root, out = new Map<string, string>()) => {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			modules(root, path, out);
		} else if (MODULE.test(name)) {
			const rel = relative(root, path).replaceAll("\\", "/");
			const key = rel.endsWith(".css") ? rel : rel.replace(MODULE, "");
			out.set(key, rel);
		}
	}
	return out;
};

describe("packages/site", () => {
	test("no file has the same path in apps/web/src and packages/site/src", () => {
		const web = modules(WEB_SRC);
		const twins = [...modules(SITE_SRC).keys()].filter((key) => web.has(key));
		expect(twins).toEqual([]);
	});

	// Titan Desktop has no apps/web: there `@/` in packages/site means
	// packages/site/src only (apps/desktop/vite.config.ts).
	test("packages/site imports only its own files through `@/`", () => {
		const site = modules(SITE_SRC);
		const outside: string[] = [];
		for (const rel of site.values()) {
			const source = readFileSync(join(SITE_SRC, rel), "utf8");
			for (const [, target] of source.matchAll(IMPORT_AT)) {
				const key = target.endsWith(".css")
					? target
					: target.replace(MODULE, "");
				if (!(site.has(key) || site.has(`${key}/index`))) {
					outside.push(`${rel} -> @/${target}`);
				}
			}
		}
		expect(outside).toEqual([]);
	});

	test("both `@/` lookups name the two folders", () => {
		const paths = (file: string) =>
			(
				JSON.parse(readFileSync(join(ROOT, file), "utf8")) as {
					compilerOptions: { paths: Record<string, string[]> };
				}
			).compilerOptions.paths["@/*"];
		expect(paths("apps/web/tsconfig.json")).toEqual([
			"./src/*",
			"../../packages/site/src/*",
		]);
		expect(paths("packages/site/tsconfig.json")).toEqual([
			"./src/*",
			"../../apps/web/src/*",
		]);
	});

	test("the website installs the package, so `bun install --filter web` brings its dependencies", () => {
		const web = JSON.parse(
			readFileSync(join(ROOT, "apps/web/package.json"), "utf8")
		) as { dependencies: Record<string, string> };
		expect(web.dependencies["@hype/site"]).toBe("workspace:*");
	});
});
