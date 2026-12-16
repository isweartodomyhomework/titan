import { describe, expect, test } from "bun:test";

import { fileFolders, MAX_ROWS, openFirst } from "./files-tree";

const files = [
	{ path: "scripts/hudlayout.res", size: 10 },
	{ path: "info.vdf", size: 1 },
	{ path: "resource/ui/HudAmmo.res", size: 3 },
	{ path: "resource/ui/hudammo10.res", size: 3 },
	{ path: "resource/ui/hudammo2.res", size: 4 },
];

describe("the files of a download", () => {
	test("one entry per folder, the download's own folder first", () => {
		const folders = fileFolders(files);
		expect(folders.map((f) => f.path)).toEqual(["", "resource/ui", "scripts"]);
		expect(folders[1]).toMatchObject({ more: 0, size: 10, total: 3 });
		expect(folders[1]?.files.map((f) => f.name)).toEqual([
			"HudAmmo.res",
			"hudammo2.res",
			"hudammo10.res",
		]);
	});

	test("search takes words in any order, from the folder or the name", () => {
		const found = fileFolders(files, " AMMO  resource ");
		expect(found.map((f) => [f.path, f.total])).toEqual([["resource/ui", 3]]);
		expect(fileFolders(files, "materials")).toEqual([]);
	});

	test("a huge folder is cut, and says how many are left out", () => {
		const [folder] = fileFolders(
			Array.from({ length: MAX_ROWS + 7 }, (_, i) => ({
				path: `maps/${i}.bsp`,
				size: 2,
			}))
		);
		expect(folder?.files.length).toBe(MAX_ROWS);
		expect(folder).toMatchObject({
			more: 7,
			size: 2 * (MAX_ROWS + 7),
			total: MAX_ROWS + 7,
		});
	});

	test("opens the first folder, and more while they are short", () => {
		const folders = fileFolders(files);
		expect(openFirst(folders, 4)).toEqual([0, 1]);
		expect(openFirst(folders, 0)).toEqual([0]);
		expect(openFirst([], 4)).toEqual([]);
	});
});
