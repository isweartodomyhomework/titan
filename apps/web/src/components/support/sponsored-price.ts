import type { StartupMeta } from "@hype/contracts/support";
import { usd } from "./format";

type Plan = StartupMeta["plans"][number];

/** "US$23.99" or "US$23.99 or 8 keys": a term's live price (#672). */
export function priceText(plan: Plan): string {
	return plan.keys
		? `${usd(plan.cents)} or ${plan.keys} keys`
		: usd(plan.cents);
}

/** The hosting plan in words, for example "Small (4 GB)". */
export function hostingText(meta: StartupMeta): string {
	return `${meta.hosting.name} (${Math.round(meta.hosting.memoryMb / 1024)} GB)`;
}

/** One sentence with every term's live price, or a pointer when prices are down. */
export function pricesSentence(meta: StartupMeta | null): string {
	const monthly = meta?.plans.find((p) => p.id === "Monthly");
	if (!(meta && monthly)) {
		return "A server costs what its hosting plan costs each month. The order page shows today's price.";
	}
	const longer = meta.plans
		.filter((p) => p.months > 1)
		.map((p) => `${p.months} months for ${priceText(p)}`)
		.join(", ");
	return `A server costs ${priceText(monthly)} a month, the price of the ${hostingText(meta)} server it runs on. You can also pay ${longer}.`;
}
