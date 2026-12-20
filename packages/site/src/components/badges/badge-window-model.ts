/**
 * The badge window (#773): every career, season and rebirth badge, the
 * levels each one covers, and where a player stands among them. Pure, so the
 * window and its tests share it. The level maths are level-badge-model.ts's
 * and @hype/contracts/rebirth's; this file only lists them.
 */
import { REBIRTH_BADGES, rebirthRule } from "@hype/contracts/rebirth";

import {
	careerRank,
	careerRankName,
	PRESTIGE_FROM,
	PRESTIGE_STEPS,
	seasonRank,
	tierNumeral,
} from "@/components/progression/level-badge-model";

export type BadgeFamily = "career" | "season" | "rebirth";

export const BADGE_FAMILIES: readonly BadgeFamily[] = [
	"career",
	"season",
	"rebirth",
];

/** One badge design and the levels (or rebirths) it covers. */
export interface BadgeStep {
	/** First level (career, season) or rebirth count (rebirth) of the step. */
	from: number;
	/** The group it is listed under: "Tier III", "Prestige", ... */
	group: string;
	/** Stable key: "career:<grade>:<tier>", "prestige:<metal>:<stars>", ... */
	key: string;
	/** "Assassin VI", "Gold rim", "5 rebirths". */
	name: string;
	/** A level that draws this badge (its first). */
	sample: number;
	/** Last one, null for the open-ended top step. */
	to: number | null;
}

/** Career: 6 grades in each of 8 tiers, then 25 prestige steps. */
function careerSteps(): BadgeStep[] {
	const steps: BadgeStep[] = [];
	for (let tier = 1; tier <= 8; tier += 1) {
		for (let grade = 0; grade < 6; grade += 1) {
			const from =
				tier === 1 ? 1 + grade * 25 : 151 + (tier - 2) * 150 + grade * 25;
			steps.push({
				from,
				group: `Tier ${tierNumeral(tier)}`,
				key: `career:${grade}:${tier}`,
				name: careerRankName({ grade, kind: "grade", tier }),
				sample: from,
				to: from + 24,
			});
		}
	}
	for (let step = 0; step < PRESTIGE_STEPS; step += 1) {
		const from = PRESTIGE_FROM + step * 100;
		const rank = careerRank(from);
		steps.push({
			from,
			group: "Prestige",
			key:
				rank.kind === "prestige"
					? `prestige:${rank.metal}:${rank.stars}`
					: `career:${from}`,
			name: careerRankName(rank),
			sample: from,
			to: step === PRESTIGE_STEPS - 1 ? null : from + 99,
		});
	}
	return steps;
}

/** Season: the rim at 1, 5, 15, 30 and 50, then a star every 50 levels. */
function seasonSteps(): BadgeStep[] {
	const starts = [1, 5, 15, 30, 50, 100, 150, 200, 250, 300];
	return starts.map((from, i) => {
		const { rim, stars } = seasonRank(from);
		const next = starts[i + 1];
		const rimName =
			rim === "plain" ? "Plain" : `${rim[0]?.toUpperCase()}${rim.slice(1)}`;
		return {
			from,
			group: stars > 0 ? "Season prestige" : "Rims",
			key: `season:${rim}:${stars}`,
			name: stars > 0 ? `${rimName} ${"★".repeat(stars)}` : `${rimName} rim`,
			sample: from,
			to: next === undefined ? null : next - 1,
		};
	});
}

/** Rebirth: the badges kept for good at 1, 2, 3, 4, 5, 10, 25 and 50. */
function rebirthSteps(): BadgeStep[] {
	return REBIRTH_BADGES.map((count, i) => {
		const next = REBIRTH_BADGES[i + 1];
		return {
			from: count,
			group: "Rebirth",
			key: `rebirth:${count}`,
			name: `${count} ${count === 1 ? "rebirth" : "rebirths"}`,
			sample: count,
			to: next === undefined ? null : next - 1,
		};
	});
}

const STEPS: Record<BadgeFamily, BadgeStep[]> = {
	career: careerSteps(),
	rebirth: rebirthSteps(),
	season: seasonSteps(),
};

export const badgeSteps = (family: BadgeFamily): readonly BadgeStep[] =>
	STEPS[family];

/** What a rebirth badge asks for and gives. */
export interface RebirthTerms {
	/** Career XP multiplier once it is done. */
	boost: number;
	/** Career level the rebirth that earns the badge needs. */
	level: number;
}

export function rebirthTerms(count: number): RebirthTerms {
	const rule = rebirthRule(count);
	return { boost: rule.boost, level: rule.level };
}

/** Where a value (a level, or a rebirth count) sits among a family's steps. */
export interface BadgePlace {
	/** Index of the current step, -1 before the first (no rebirth yet). */
	current: number;
	/** Index of the next step, -1 at the top. */
	next: number;
	/** Levels (or rebirths) to the next step, 0 at the top. */
	toNext: number;
}

export function badgePlace(family: BadgeFamily, value: number): BadgePlace {
	const steps = STEPS[family];
	const n = Number.isFinite(value) ? Math.floor(value) : 0;
	let current = -1;
	for (const [i, step] of steps.entries()) {
		if (n >= step.from) {
			current = i;
		}
	}
	const next = current + 1 < steps.length ? current + 1 : -1;
	const nextStep = next === -1 ? undefined : steps[next];
	return { current, next, toNext: nextStep ? nextStep.from - n : 0 };
}

/** Earned: at or below the player's step. */
export const badgeEarned = (place: BadgePlace, index: number): boolean =>
	index <= place.current;

/** "Levels 151 to 175", "Level 3,601 and up", "Rebirths 10 to 24". */
export function stepRange(
	family: BadgeFamily,
	step: BadgeStep,
	format: (n: number) => string = String
): string {
	const unit = family === "rebirth" ? "Rebirth" : "Level";
	if (step.to === null) {
		return `${unit} ${format(step.from)} and up`;
	}
	if (step.to === step.from) {
		return `${unit} ${format(step.from)}`;
	}
	return `${unit}s ${format(step.from)} to ${format(step.to)}`;
}

/** "38 levels to Assassin VII", "1 more rebirth to the 10 rebirths badge". */
export function nextWords(
	family: BadgeFamily,
	place: BadgePlace,
	format: (n: number) => string = String
): string {
	const steps = STEPS[family];
	const next = place.next === -1 ? undefined : steps[place.next];
	if (!next) {
		return family === "rebirth"
			? "Every rebirth badge is earned."
			: "The top badge. Every level from here keeps it.";
	}
	if (family === "rebirth") {
		const left = place.toNext;
		return `${format(left)} more ${left === 1 ? "rebirth" : "rebirths"} for the ${next.name} badge.`;
	}
	const left = place.toNext;
	return `${format(left)} ${left === 1 ? "level" : "levels"} to ${next.name}.`;
}
