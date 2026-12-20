// Economy contract: `amount:<key>` counters (#472), whole amounts for the
// career and season stats (kept out of economy.ts, which is at its line limit).
import { defineCounterPrefix } from "../../registry";

/** Allowed `amount:<key>` keys: stats counted in whole amounts (health, credits), not events. */
export const AMOUNT_KEYS = [
	"damage",
	"healing",
	"damageTaken",
	"creditsCollected",
] as const;
export type AmountKey = (typeof AMOUNT_KEYS)[number];

export const amountCounterPrefix = defineCounterPrefix({
	cap: { burst: 2_000_000, perDay: 2_000_000_000, perMinute: 2_000_000 },
	description:
		"Career and season amounts (`Profile.stats.<key>` and the season's `SeasonPlayer.stats.<key>` += delta): `damage` (health removed from enemies, no overkill), `healing` (health restored to others), `damageTaken` (health lost to enemies), `creditsCollected` (MvM credits picked up). Unknown keys are ignored.",
	domain: "economy",
	examples: ["amount:damage", "amount:healing", "amount:creditsCollected"],
	prefix: "amount",
});
