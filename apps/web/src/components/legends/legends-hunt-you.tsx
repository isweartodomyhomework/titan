"use client";

import { fullNumber } from "@hype/contracts/number-format";

import { useLegendYou } from "./legends-me";

/**
 * A signed-in viewer's own damage on one legend: "Your damage: 12,345, rank
 * 4". Asked only while signed in; shows nothing signed out, before the
 * answer, without damage or when the read fails.
 */
export function LegendsHuntYou({ slot }: { slot: number }) {
	const { you } = useLegendYou(slot);
	if (!you || you.damage <= 0) {
		return null;
	}
	const rank = you.rank === null ? "" : `, rank ${you.rank}`;
	const lines = [
		`Your damage: ${fullNumber(you.damage)}${rank}.`,
		you.finalBlow ? "You landed the final blow." : "",
		you.bannerEarned ? "Banner earned." : "",
	];
	return <p className="rotl-hunt-you">{lines.filter(Boolean).join(" ")}</p>;
}
