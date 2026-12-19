// Monthly server-cost progress bar (legacy servers.php "Server costs").
import type { ServerCostsResponse } from "@hype/contracts/servers";

import { getServersConfig } from "./discord";
import { startOfMonth } from "./format";
import { sumDonationsSince } from "./integrations";

const MIN_BAR_PERCENT = 5;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Major → minor units (cents), rounded: money on the wire is integer cents. */
export const toMinorUnits = (major: number) => Math.round(major * 100);

/**
 * The bar against what the servers really cost this month, or nothing:
 * without a real cost (`null`, or not above 0) there is no goal to show, so
 * `available` is false and every goal figure is 0 (titantf/titan#954).
 */
export function costProgress(
	raised: number,
	monthlyCost: number | null
): Pick<
	ServerCostsResponse,
	"available" | "goal" | "goalCents" | "percent" | "width"
> {
	if (monthlyCost === null || !(monthlyCost > 0)) {
		return { available: false, goal: 0, goalCents: 0, percent: 0, width: 0 };
	}
	const goal = round2(monthlyCost);
	const percent = Math.max(0, (raised / goal) * 100);
	return {
		available: true,
		goal,
		goalCents: toMinorUnits(goal),
		percent,
		width: Math.min(100, Math.max(MIN_BAR_PERCENT, percent)),
	};
}

/**
 * Donations whose payment date falls in the current (UTC) month, in the
 * config currency. Donations in other currencies are reported separately, not
 * converted.
 *
 * The goal is the real monthly server cost. No cost feed exists yet (the
 * Azure Cost Management link of #954 needs a read-only cost credential), so
 * the cost is unknown and `available` is false: the cards that show it stay
 * hidden. The hand-typed `ServersConfig.monthlyGoal` is no longer read: it was
 * never what the servers cost.
 */
export async function getServerCosts(
	now = new Date()
): Promise<ServerCostsResponse> {
	const config = await getServersConfig();
	const currency = config.monthlyGoalCurrency.toUpperCase();
	const { byCurrency } = await sumDonationsSince(startOfMonth(now));
	const raised = round2(byCurrency[currency] ?? 0);
	return {
		...costProgress(raised, null),
		currency,
		otherCurrencies: Object.entries(byCurrency)
			.filter(([code]) => code !== currency)
			.map(([code, amount]) => ({
				amount: round2(amount),
				amountCents: toMinorUnits(amount),
				currency: code,
			}))
			.sort((a, b) => a.currency.localeCompare(b.currency)),
		raised,
		raisedCents: toMinorUnits(raised),
	};
}
