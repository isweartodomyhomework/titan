import type { InstallReport } from "./types";

/** What to say when an update split files off into packs of their own. */
export function movedNote(moved: InstallReport["moved"]): string | undefined {
	if (moved.length === 0) {
		return;
	}
	const names = moved.map((pack) => pack.name).join(" and ");
	return moved.length === 1
		? `${names} is now a separate pack. Your files were kept.`
		: `${names} are now separate packs. Your files were kept.`;
}
