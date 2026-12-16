"use client";

import {
	COUNTED_MEMBERS,
	GUILD_BASE_SEATS,
} from "@hype/contracts/guilds-rules";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";

import { CountedFigures } from "../rules-drawn/figures";
import type { BoardPeriod } from "../types";

// The week and season boards. Not drawn yet: the live board ranks by the
// members' total XP, and weekly points need the guild weekly system.

export const PERIODS: {
	id: BoardPeriod;
	line: string;
	score: string;
	title: string;
}[] = [
	{
		id: "week",
		line: `A guild's score is its best ${COUNTED_MEMBERS} members this week.`,
		score: "Points",
		title: "This week",
	},
	{
		id: "season",
		line: "The season adds up each week's score.",
		score: "Season points",
		title: "This season",
	},
	{
		id: "all",
		line: "All time ranks by the total XP of a guild's members.",
		score: "Total XP",
		title: "All time",
	},
];

/** The tabs of the board: this week, this season, all time. */
export function BoardPeriods({
	onPeriodChange,
	period,
}: {
	onPeriodChange: (period: BoardPeriod) => void;
	period: BoardPeriod;
}) {
	return (
		<Tabs
			onValueChange={(value) => onPeriodChange(value as BoardPeriod)}
			value={period}
		>
			<TabsList>
				{PERIODS.map((p) => (
					<TabsTrigger key={p.id} value={p.id}>
						{p.title}
					</TabsTrigger>
				))}
			</TabsList>
		</Tabs>
	);
}

/** The fair-score rule next to the board: fifty figures, fifteen lit. */
export function FairScore({
	figures = true,
	line,
}: {
	/** False where the best-15 rule does not apply (all time). */
	figures?: boolean;
	line: string;
}) {
	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-tint px-4 py-3">
			{figures ? (
				<CountedFigures
					counted={COUNTED_MEMBERS}
					showText={false}
					total={GUILD_BASE_SEATS}
				/>
			) : null}
			<p className="text-muted-foreground text-sm">{line}</p>
		</div>
	);
}
