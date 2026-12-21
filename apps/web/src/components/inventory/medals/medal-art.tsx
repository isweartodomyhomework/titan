"use client";

import { FamilyMedalArt } from "@/components/badges-3d/family-medal-art";
import { LegacyMedal } from "@/components/brand/legacy-medal";
import { LevelBadge } from "@/components/progression/level-badge";
import { RebirthBadgeArt } from "@/components/rebirth/rebirth-badge-art";
import { SeasonBadgeArt } from "@/components/seasons/season-badge-art";
import { SeasonRankBadge } from "@/components/seasons/season-rank-badge";

import type { MedalArt } from "./medal-catalog";

/** January of the first season: a stand-in date for medals not earned yet. */
const DEFAULT_START = "2026-01-01T00:00:00.000Z";

/**
 * The 2D drawing of a medal, `size` px tall: what a tile shows before (or
 * instead of) its 3D model, and the picture screen readers get.
 */
export function MedalArt2D({ art, size }: { art: MedalArt; size: number }) {
	switch (art.kind) {
		case "level":
			return <LevelBadge kind={art.level} level={art.value} size={size} />;
		case "collector":
			return (
				<LevelBadge
					complete={art.complete}
					kind={art.of}
					level={art.value}
					size={size}
				/>
			);
		case "rebirth":
			return <RebirthBadgeArt rebirths={art.rebirths} size={size} />;
		case "season-end":
			return (
				<SeasonBadgeArt
					kind={art.badge}
					season={{
						number: art.season.number,
						startsAt: art.season.startsAt || DEFAULT_START,
					}}
					size={size >= 96 ? "lg" : "md"}
				/>
			);
		case "season-rank":
			return (
				<SeasonRankBadge
					rank={art.place}
					season={{
						name: art.season.name,
						number: art.season.number,
						startsAt: art.season.startsAt || DEFAULT_START,
					}}
					size={size >= 160 ? "lg" : "md"}
				/>
			);
		case "legacy":
			return (
				<LegacyMedal
					at={art.year ? `${art.year}-06-01T00:00:00.000Z` : null}
					generation={art.generation}
					size={size}
				/>
			);
		case "family":
			return (
				<FamilyMedalArt medalKey={art.key} number={art.number} size={size} />
			);
		default:
			return null;
	}
}
