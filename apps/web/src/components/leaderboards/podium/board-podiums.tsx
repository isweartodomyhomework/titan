import type { CountryRow, OverallRow } from "@hype/contracts/stats";
import { profileHref } from "@/components/core/user-chip";
import { boardHref, type CountryRankBy } from "@/components/stats/board-scope";
import { formatNumber } from "@/lib/format";
import { LeaderboardPodium } from "./leaderboard-podium";
import { PodiumMerc } from "./podium-merc";
import { type PodiumEntry, toPodiumEntries } from "./podium-model";

/** The first three players of the overall board, by score (XP). */
export const overallPodiumEntries = (rows: readonly OverallRow[]) =>
	toPodiumEntries(rows, (row, rank) => ({
		avatarUrl: row.player.avatar,
		figure: (
			<PodiumMerc
				avatarUrl={row.player.avatar}
				href={profileHref(row.player.steamId)}
				name={row.player.name}
				rank={rank}
				steamId={row.player.steamId}
			/>
		),
		href: profileHref(row.player.steamId),
		name: row.player.name,
		steamId: row.player.steamId,
		value: `${formatNumber(row.score)} score`,
	}));

/** What the plaque and the kicker say for each "Rank by" choice. */
const COUNTRY_VALUE: Record<
	CountryRankBy,
	{ label: string; value: (row: CountryRow) => string }
> = {
	averageScore: {
		label: "average XP",
		value: (row) => `${formatNumber(row.averageScore)} average XP`,
	},
	players: {
		label: "players",
		value: (row) =>
			`${formatNumber(row.players)} ${row.players === 1 ? "player" : "players"}`,
	},
	score: {
		label: "total XP",
		value: (row) => `${formatNumber(row.score)} XP`,
	},
};

/**
 * The first three countries in the order the table shows them (`rows` are
 * already placed by the chosen ranking). A country opens its player board;
 * one without a known code has no board and no flag of its own.
 */
export const countryPodiumEntries = (
	rows: readonly CountryRow[],
	by: CountryRankBy
): PodiumEntry[] =>
	toPodiumEntries(rows, (row) => ({
		flagCode: row.code,
		href: row.code
			? boardHref("/leaderboards", { country: row.code })
			: undefined,
		name: row.name,
		value: COUNTRY_VALUE[by].value(row),
	}));

/** The overall board's podium (the table under it keeps all the rows). */
export function OverallPodium({ rows }: { rows: readonly OverallRow[] }) {
	return (
		<LeaderboardPodium
			className="mb-6"
			entries={overallPodiumEntries(rows)}
			metricLabel="score"
		/>
	);
}

/** The countries board's podium, following the "Rank by" choice. */
export function CountryPodium({
	by,
	rows,
}: {
	by: CountryRankBy;
	rows: readonly CountryRow[];
}) {
	return (
		<LeaderboardPodium
			className="mb-6"
			entries={countryPodiumEntries(rows, by)}
			metricLabel={COUNTRY_VALUE[by].label}
		/>
	);
}
