// A legend's signature skill (#867) for the roster and the one up close
// (legends-seven.tsx, legends-up-close.tsx): the game plugin's own skill, from
// contract LEGEND_SIGNATURES (kept in line with titan-legends/signature.sp by
// its test), picked by the legend's power key (legends-seven-data.ts).
import {
	LEGEND_SIGNATURES,
	type LegendPower,
	type LegendSignature,
} from "@hype/contracts/legends-hunt";

/** The skill of a power key, or null (The Larper, #973, is a power with none on top). */
export function signatureOf(
	powerKey: LegendPower | null | undefined
): LegendSignature | null {
	return powerKey ? (LEGEND_SIGNATURES[powerKey] ?? null) : null;
}

/**
 * The warning as the game prints it in chat and on screen, after the
 * legend's title: "Legend I · Name is calling in a NUKE! ...".
 */
export function signatureWarning(
	signature: LegendSignature,
	numeral: string,
	name: string
): string {
	return `Legend ${numeral} · ${name} ${signature.warning}`;
}

/** The wind-up, the cap per spawn and the cooldown, in plain words. */
export function signatureTiming(signature: LegendSignature): string {
	const casts = signature.perFight === 1 ? "cast" : "casts";
	return `Starts ${signature.windupSeconds} s after the warning. Up to ${signature.perFight} ${casts} per spawn, at least ${signature.cooldownSeconds} s apart.`;
}
