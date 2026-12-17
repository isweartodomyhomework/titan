// Game paths: forward slashes, lower case (Linux TF2 only finds lower case
// files), ".." resolved the way the engine's filesystem does.

export function normalisePath(path: string): string {
	const parts: string[] = [];
	for (const part of path.replaceAll("\\", "/").toLowerCase().split("/")) {
		if (part === "" || part === ".") {
			continue;
		}
		if (part === "..") {
			if (parts.length === 0) {
				throw new Error(`Path climbs above the game root: ${path}`);
			}
			parts.pop();
			continue;
		}
		parts.push(part);
	}
	return parts.join("/");
}

/** A #base path is relative to the folder of the file that names it. */
export function resolveRelative(fromFile: string, relative: string): string {
	const folder = normalisePath(fromFile).split("/").slice(0, -1).join("/");
	return normalisePath(folder ? `${folder}/${relative}` : relative);
}

/**
 * True for a file's own name with no folder in it: no slash, backslash or
 * drive colon, and not "." or "..". An uploaded file is named this way, so a
 * name can never point at another folder.
 */
const FOLDER_CHARACTER = /[/\\:]/;

export function isBareFileName(name: string): boolean {
	return (
		name !== "" && name !== "." && name !== ".." && !FOLDER_CHARACTER.test(name)
	);
}
