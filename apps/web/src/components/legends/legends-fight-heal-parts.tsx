import type {
	LegendEscort,
	LegendSabotage,
} from "@hype/contracts/legends-hunt";
import { fullNumber } from "@hype/contracts/number-format";
import { TriangleAlertIcon } from "lucide-react";

import { escortPercent } from "./legends-fight-heal";
import { validTime } from "./legends-fight-text";
import { LegendsTimeLeft } from "./legends-time-left";
import "./legends-fight-heal.css";

/**
 * The healer escort under the big bar while it lives (#1002): its name, its
 * own small health bar and what it heals the legend an hour. Nothing once
 * it falls (the read sends null).
 */
export function FightEscort({
	escort,
	legendName,
}: {
	escort: LegendEscort | null;
	legendName: string;
}) {
	if (!escort) {
		return null;
	}
	const hp = Math.max(0, escort.hp);
	const numbers = `${fullNumber(hp)} of ${fullNumber(escort.maxHp)} HP`;
	const perHour = fullNumber(escort.healPerHour);
	const note = `Heals ${legendName} ${perHour} HP an hour until it falls.`;
	return (
		<div className="rotl-fight-escort">
			<p className="rotl-fight-escort-head">
				<span>Escort</span>
				<b>{escort.name}</b>
				<span className="rotl-fight-escort-hp">{numbers}</span>
			</p>
			<div
				aria-label={`${escort.name}: health left`}
				aria-valuemax={escort.maxHp}
				aria-valuemin={0}
				aria-valuenow={Math.min(hp, escort.maxHp)}
				aria-valuetext={numbers}
				className="rotl-fight-escort-bar"
				role="progressbar"
			>
				<span style={{ width: `${escortPercent(escort)}%` }} />
			</div>
			{escort.healPerHour > 0 ? (
				<p className="rotl-fight-escort-note">{note}</p>
			) : null}
		</div>
	);
}

/**
 * The sabotage in force (#1002): one line with its name and the time left.
 * Nothing without one.
 */
export function FightSabotage({
	sabotage,
}: {
	sabotage: LegendSabotage | null;
}) {
	if (!sabotage) {
		return null;
	}
	return (
		<p className="rotl-fight-sabotage">
			<TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
			<b>{sabotage.label}</b>
			<span>Speeds up its regen until an order is filled.</span>
			{validTime(sabotage.endsAt) ? (
				<LegendsTimeLeft ended="Ending now" until={sabotage.endsAt} />
			) : null}
		</p>
	);
}
