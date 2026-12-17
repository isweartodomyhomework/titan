// The files of a download or of a folder in tf/custom, grouped by folder for the
// branch tree that lists them (pure, unit tested).
import { formatNumber } from "./format";

export interface PackFile {
	path: string;
	size: number;
}

export interface FileFolder {
	files: { name: string; path: string; size: number }[];
	/** Files left out of `files`, so a huge folder stays quick to draw. */
	more: number;
	/** From the top folder; empty for files right in it. */
	path: string;
	size: number;
	total: number;
}

export const fileCount = (n: number) =>
	`${formatNumber(n)} file${n === 1 ? "" : "s"}`;

/** Rows drawn per folder. */
export const MAX_ROWS = 300;

const order = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const SPACES = /\s+/u;

/** One entry per folder that holds files matching every word of `query`. */
export function fileFolders(
	files: readonly PackFile[],
	query = ""
): FileFolder[] {
	const words = query.trim().toLowerCase().split(SPACES);
	const folders = new Map<string, FileFolder>();
	for (const { path, size } of files) {
		const lower = path.toLowerCase();
		if (!words.every((word) => lower.includes(word))) {
			continue;
		}
		const cut = path.lastIndexOf("/");
		const dir = path.slice(0, Math.max(0, cut));
		let folder = folders.get(dir);
		if (!folder) {
			folder = { files: [], more: 0, path: dir, size: 0, total: 0 };
			folders.set(dir, folder);
		}
		folder.files.push({ name: path.slice(cut + 1), path, size });
		folder.size += size;
		folder.total += 1;
	}
	const sorted = [...folders.values()].sort((a, b) =>
		order.compare(a.path, b.path)
	);
	for (const folder of sorted) {
		folder.files.sort((a, b) => order.compare(a.name, b.name));
		folder.more = Math.max(0, folder.files.length - MAX_ROWS);
		folder.files.length = Math.min(folder.files.length, MAX_ROWS);
	}
	return sorted;
}

/** The first folders, by index, that together show about `rows` files. */
export function openFirst(folders: readonly FileFolder[], rows: number) {
	const open: number[] = [];
	let shown = 0;
	for (const [i, folder] of folders.entries()) {
		shown += folder.files.length;
		if (i > 0 && shown > rows) {
			break;
		}
		open.push(i);
	}
	return open;
}
