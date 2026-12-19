// Old Titan 2 DLC in tf/custom (`scan_legacy_content`, `remove_legacy_content`),
// split from types.ts, which re-exports them.

/** Old Titan 2 DLC found directly in tf/custom (`scan_legacy_content`). */
export interface LegacyEntry {
	/** VPK data chunks moved with the entry. */
	chunks: string[];
	fileCount: number;
	kind: "folder" | "vpk" | "file";
	name: string;
	/** Every file is a known DLC file, or it is named like the DLC. */
	reason: "known_files" | "known_name";
	size: number;
}

export interface LegacyScan {
	customDir: string;
	entries: LegacyEntry[];
	totalSize: number;
}

export interface LegacyCleanup {
	/** tf/custom/_titan_backup_<date>, where the entries were moved. */
	backupDir: string;
	/** Folder name inside tf/custom, passed back to undo the move. */
	backupName: string;
	moved: string[];
	size: number;
}
