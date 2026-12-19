// Live values in help articles (titantf/titan#672). An article writes a
// marker such as `{{sponsored-prices}}`; reads swap it for today's figures, so
// no price is typed into the help pack.
import { startupPrices } from "../startups/prices";

const SPONSORED_PRICES = "{{sponsored-prices}}";

const usd = new Intl.NumberFormat("en-US", {
	currency: "USD",
	style: "currency",
});

type Prices = Awaited<ReturnType<typeof startupPrices>>;

/** The sponsored server price table as Markdown. */
export function pricesTable(prices: Prices): string {
	const gb = Math.round(prices.hosting.memoryMb / 1024);
	const rows = prices.plans.map((p) => {
		const keys = p.keys ? ` or ${p.keys} TF2 keys` : "";
		const months = p.months === 1 ? "1 month" : `${p.months} months`;
		return `| ${p.id} | ${usd.format(p.cents / 100)} USD${keys} | ${months} |`;
	});
	return [
		"| Plan | Price | Covers |",
		"| --- | --- | --- |",
		...rows,
		"",
		`The server runs on the ${prices.hosting.name} hosting plan (${gb} GB of memory).`,
	].join("\n");
}

const UNAVAILABLE =
	"Prices could not be loaded right now. [Order a server](/servers/sponsored/order) always shows today's price.";

/** The article text with its live markers filled in. */
export async function withLiveValues(content: string): Promise<string> {
	if (!content.includes(SPONSORED_PRICES)) {
		return content;
	}
	const table = await startupPrices().then(pricesTable, () => UNAVAILABLE);
	return content.replaceAll(SPONSORED_PRICES, table);
}
