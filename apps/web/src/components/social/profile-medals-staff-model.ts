import {
	ADMIN_RANK_MIN_LEVEL,
	ADMIN_RANK_NAMES,
	ADMIN_RANKS,
	type AdminBadge,
	type AdminRank,
	adminXpForLevel,
} from "@hype/contracts/admin-xp";
import {
	CONTRIBUTOR_LEVELS,
	CONTRIBUTOR_POINTS,
	type ContributorLevel,
} from "@hype/contracts/contributor-levels";

import type { StaffLevelBadgeTarget } from "@/components/progression/staff-level-badge";
import { formatNumberFull } from "@/lib/format";

/*
 * The level badges of #1240 on the profile's Medals card (#1333): a staff
 * member's Team level (the admin rank and level, Team levels on the Team
 * page) and a contributor's level from GitHub work. Every rank or level
 * reached is a badge, the current one first, like a medal family. Pure;
 * profile-medals-staff.tsx draws it.
 */

/** What a badge's popover says: its place, its range and the way on. */
export interface StaffLevelInspection {
	/** How the badge is earned, in a sentence. */
	how: string;
	/** "1,200 team XP to team level 10.", or where the holder is now. */
	next: string;
	/** From the badge's start to the next step, 0 to 100; null when not shown. */
	percent: number | null;
	/** "Team levels 5 to 9", "15 to 39 points". */
	range: string;
	/** Where the holder stands: "team level 9, 4,321 team XP". */
	standing: string;
	/** "Team rank 2 of 6", "Contributor level 3 of 5". */
	tier: string;
}

export interface StaffLevelItem {
	/** Under the badge on the card: "Warden Lv 9", "Builder Lv 3". */
	caption: string;
	id: string;
	inspection: StaffLevelInspection;
	/** In the popover's head and the phone sheet's title. */
	name: string;
	target: StaffLevelBadgeTarget;
}

export interface StaffLevelShelf {
	id: "contributor" | "team";
	items: StaffLevelItem[];
	title: string;
}

const fmt = formatNumberFull;

const plural = (n: number, one: string, many: string) =>
	`${fmt(n)} ${n === 1 ? one : many}`;

function percentBetween(value: number, from: number, to: number): number {
	if (to <= from) {
		return 100;
	}
	return Math.min(100, Math.max(0, ((value - from) / (to - from)) * 100));
}

const TEAM_HOW =
	"Staff earn team XP for closed reports, decided appeals, bans and other moderation, time on the servers and hosted events.";

function rankRange(index: number): string {
	const rank = ADMIN_RANKS[index] as AdminRank;
	const from = ADMIN_RANK_MIN_LEVEL[rank];
	const after = ADMIN_RANKS[index + 1];
	return after
		? `Team levels ${fmt(from)} to ${fmt(ADMIN_RANK_MIN_LEVEL[after] - 1)}`
		: `Team level ${fmt(from)} and up`;
}

/** The current rank's way on: the next level, and the next rank's start. */
function teamNext(badge: AdminBadge, index: number): string {
	const after = ADMIN_RANKS[index + 1];
	const rankLine = after
		? `${ADMIN_RANK_NAMES[after]} from team level ${fmt(ADMIN_RANK_MIN_LEVEL[after])}.`
		: "The top team rank.";
	if (badge.level === undefined || badge.xp === undefined) {
		return rankLine;
	}
	const missing = Math.max(0, adminXpForLevel(badge.level + 1) - badge.xp);
	return `${fmt(missing)} team XP to team level ${fmt(badge.level + 1)}. ${rankLine}`;
}

function teamStanding(badge: AdminBadge): string {
	if (badge.level === undefined) {
		return `${badge.rankName} rank`;
	}
	const xp = badge.xp === undefined ? "" : `, ${fmt(badge.xp)} team XP`;
	return `team level ${fmt(badge.level)}${xp}`;
}

/** The Team levels shelf: every rank reached, the current one first. */
export function teamShelf(badge: AdminBadge): StaffLevelShelf | null {
	const reached = ADMIN_RANKS.indexOf(badge.rank);
	if (reached < 0) {
		return null;
	}
	const standing = teamStanding(badge);
	const items = ADMIN_RANKS.slice(0, reached + 1).map(
		(rank, index): StaffLevelItem => {
			const name = ADMIN_RANK_NAMES[rank];
			const current = index === reached;
			const level = current ? badge.level : undefined;
			const xp = current && level !== undefined ? badge.xp : undefined;
			return {
				caption: level === undefined ? name : `${name} Lv ${fmt(level)}`,
				id: `team:${rank}`,
				inspection: {
					how: `${TEAM_HOW} ${name} starts at team level ${fmt(ADMIN_RANK_MIN_LEVEL[rank])}.`,
					next: current
						? teamNext(badge, index)
						: `Passed: ${badge.rankName} now.`,
					percent:
						level === undefined || xp === undefined
							? null
							: percentBetween(
									xp,
									adminXpForLevel(level),
									adminXpForLevel(level + 1)
								),
					range: rankRange(index),
					standing,
					tier: `Team rank ${fmt(index + 1)} of ${fmt(ADMIN_RANKS.length)}`,
				},
				name,
				target:
					level === undefined
						? { kind: "admin", rank }
						: { kind: "admin", level, rank },
			};
		}
	);
	return { id: "team", items: items.reverse(), title: "Team levels" };
}

const CONTRIBUTOR_HOW = `Merged pull requests (${CONTRIBUTOR_POINTS.mergedPr} points each) and issues closed as completed (${CONTRIBUTOR_POINTS.completedIssue} point each) in titantf's public GitHub repositories, for players with a linked GitHub account.`;

function contributorStanding(level: ContributorLevel): string {
	const work = [
		level.mergedPrs > 0
			? plural(level.mergedPrs, "merged pull request", "merged pull requests")
			: "",
		level.completedIssues > 0
			? plural(level.completedIssues, "completed issue", "completed issues")
			: "",
	].filter(Boolean);
	const points = plural(level.points, "point", "points");
	return work.length > 0 ? `${points}: ${work.join(" and ")}` : points;
}

/** The Contributor levels shelf: every level reached, the current one first. */
export function contributorShelf(
	level: ContributorLevel
): StaffLevelShelf | null {
	const steps = CONTRIBUTOR_LEVELS.filter((s) => s.level <= level.level);
	if (steps.length === 0) {
		return null;
	}
	const standing = contributorStanding(level);
	const items = steps.map((step, index): StaffLevelItem => {
		const after = CONTRIBUTOR_LEVELS[index + 1];
		const current = step.level === level.level;
		let next = `Passed: ${level.name} now.`;
		if (current) {
			next = level.next
				? `${plural(Math.max(0, level.next.points - level.points), "point", "points")} to ${level.next.name}.`
				: "The top contributor level.";
		}
		return {
			caption: `${step.name} Lv ${fmt(step.level)}`,
			id: `contributor:${step.level}`,
			inspection: {
				how: CONTRIBUTOR_HOW,
				next,
				percent:
					current && level.next
						? percentBetween(level.points, step.points, level.next.points)
						: null,
				range: after
					? `${fmt(step.points)} to ${plural(after.points - 1, "point", "points")}`
					: `${plural(step.points, "point", "points")} and up`,
				standing,
				tier: `Contributor level ${fmt(step.level)} of ${fmt(CONTRIBUTOR_LEVELS.length)}`,
			},
			name: step.name,
			target: { kind: "contributor", level: step.level },
		};
	});
	return {
		id: "contributor",
		items: items.reverse(),
		title: "Contributor levels",
	};
}

/** The level badge shelves a profile has, Team levels first. */
export function staffLevelShelves({
	adminBadge,
	contributorLevel,
}: {
	adminBadge: AdminBadge | null;
	contributorLevel: ContributorLevel | null;
}): StaffLevelShelf[] {
	return [
		adminBadge ? teamShelf(adminBadge) : null,
		contributorLevel ? contributorShelf(contributorLevel) : null,
	].filter((s): s is StaffLevelShelf => s !== null);
}
