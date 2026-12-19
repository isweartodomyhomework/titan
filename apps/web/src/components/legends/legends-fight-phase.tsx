import {
	LEGEND_MODIFIER_INFO,
	LEGEND_PHASE_INFO,
	LEGEND_PHASES,
	type LegendFight,
	type LegendPhase,
	legendVoteWinner,
} from "@hype/contracts/legends-hunt";

/** Where each phase sits on the bar, from the phase lines. */
const pct = (share: number) => `${Math.round(share * 100)}%`;
const WEAK = pct(LEGEND_PHASE_INFO.weakPoint.below);
const LAST = pct(LEGEND_PHASE_INFO.lastStand.below);
const RANGE: Record<LegendPhase, string> = {
	armour: `Above ${WEAK}`,
	lastStand: `Under ${LAST}`,
	weakPoint: `${WEAK} to ${LAST}`,
};

/** The phase lines as shares of the bar, for the marks on it. */
export const PHASE_MARKS = [
	LEGEND_PHASE_INFO.weakPoint.below,
	LEGEND_PHASE_INFO.lastStand.below,
] as const;

/**
 * The modifier in force once the vote closed: the stored winner, or the
 * one the closing job will store (most votes, a tie is Rally).
 */
function closedWinner(vote: LegendFight["vote"]) {
	if (vote.open) {
		return null;
	}
	if (vote.winner) {
		return vote.winner;
	}
	const counts = Object.fromEntries(vote.options.map((o) => [o.id, o.votes]));
	return legendVoteWinner(counts);
}

/**
 * The legend's phase under the bar: the three phases in order with the
 * current one lit, what it changes, and the vote's modifier once it closed.
 * A phase never goes back, so the ones before it read as done.
 */
export function FightPhase({ fight }: { fight: LegendFight }) {
	const now = LEGEND_PHASES.indexOf(fight.phase);
	const winner = closedWinner(fight.vote);
	return (
		<div className="rotl-fight-phase" data-phase={fight.phase}>
			<ol aria-label="Phases" className="rotl-fight-phases">
				{LEGEND_PHASES.map((phase, i) => (
					<li
						aria-current={i === now ? "step" : undefined}
						data-done={i < now ? "" : undefined}
						data-now={i === now ? "" : undefined}
						key={phase}
					>
						<b>{LEGEND_PHASE_INFO[phase].label}</b>
						<span>{RANGE[phase]}</span>
					</li>
				))}
			</ol>
			<p className="rotl-fight-phase-text">
				<b>{fight.phaseLabel}.</b> {fight.phaseText}
			</p>
			{winner ? (
				<p className="rotl-fight-modifier">
					<span>Voted</span>
					<b>{LEGEND_MODIFIER_INFO[winner].label}</b>
					{LEGEND_MODIFIER_INFO[winner].text}
				</p>
			) : null}
		</div>
	);
}
