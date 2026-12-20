/** A team of the coinflip coin. */
export type CoinTeam = "blu" | "red";

/** The team marks as path data, in a 2000 box round each mark's centre. */
export const TEAM_MARKS: Record<CoinTeam, string>;

/**
 * Draws the mark of `team` in white, centred in a `size` square and scaled
 * to `fill` of it; `grow` widens every edge (in the mark's own units).
 */
export function drawTeamMark(
	ctx: CanvasRenderingContext2D,
	size: number,
	team: CoinTeam,
	fill?: number,
	grow?: number
): void;
