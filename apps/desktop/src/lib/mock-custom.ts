// Seed list for the Custom page in the browser mock.
import type { CustomEntry } from "./types";

const MB = 1024 * 1024;

export function seedCustomEntries(): CustomEntry[] {
	const NOW = Math.floor(Date.now() / 1000);
	return [
		{
			chunks: [],
			conflicts: 3,
			contentType: "hud",
			enabled: true,
			fileCount: 412,
			kind: "folder",
			modified: NOW - 86_400 * 30,
			name: "toonhud",
			size: 18 * MB,
		},
		{
			chunks: ["hitsounds_000.vpk"],
			conflicts: 1,
			contentType: "hitsound",
			enabled: true,
			fileCount: 2,
			kind: "vpk",
			modified: NOW - 86_400 * 120,
			name: "hitsounds_dir.vpk",
			size: 0.4 * MB,
		},
		{
			chunks: [],
			conflicts: 3,
			contentType: "skin",
			enabled: true,
			fileCount: 96,
			kind: "folder",
			modified: NOW - 86_400 * 2,
			name: "australium-rocket",
			size: 42 * MB,
		},
		{
			chunks: [],
			conflicts: 1,
			contentType: "config",
			enabled: true,
			fileCount: 7,
			kind: "folder",
			modified: NOW - 3600,
			name: "mastercomfig",
			size: 0.2 * MB,
		},
		{
			chunks: [],
			conflicts: 0,
			contentType: "titan_pack",
			enabled: true,
			fileCount: 812,
			kind: "folder",
			modified: NOW - 86_400 * 9,
			name: "titan-core",
			size: 241 * MB,
		},
		{
			chunks: [],
			conflicts: 0,
			contentType: "hud",
			enabled: false,
			fileCount: 380,
			kind: "folder",
			modified: NOW - 86_400 * 400,
			name: "rayshud",
			size: 12 * MB,
		},
	];
}
