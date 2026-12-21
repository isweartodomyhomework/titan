// List prices of Azure VMs and managed disks from the public Azure Retail
// Prices API (prices.azure.com, no sign-in) for the server cost card
// (titantf/titan#954). Pay-as-you-go Linux prices in US dollars; what Azure
// bills can differ (credits, discounts, network traffic).

const PRICES_URL = "https://prices.azure.com/api/retail/prices";
const API_VERSION = "2023-01-01-preview";
const TIMEOUT_MS = 30_000;
/** Pages followed per query, so a runaway NextPageLink cannot loop forever. */
const MAX_PAGES = 5;
/** Azure's hours in a month for monthly VM prices (24 × 365 / 12). */
export const HOURS_PER_MONTH = 730;
/** Region, VM size and disk tier names: letters, digits and "_" only. */
const NAME_RE = /^[A-Za-z0-9_]+$/;
const EXCLUDED_PRODUCT_RE = /windows|cloud services/i;
const EXCLUDED_SKU_RE = /spot|low priority/i;

/** One row of the Retail Prices API. */
export interface RetailPrice {
	armSkuName?: string;
	currencyCode?: string;
	effectiveStartDate?: string;
	meterName?: string;
	productName?: string;
	retailPrice?: number;
	skuName?: string;
	type?: string;
	unitOfMeasure?: string;
}

/** Managed disk type → product name and tier letter in the price list. */
const DISK_PRODUCTS: Readonly<
	Record<string, { letter: string; min: number; product: string }>
> = {
	Premium_LRS: { letter: "P", min: 1, product: "Premium SSD Managed Disks" },
	StandardSSD_LRS: {
		letter: "E",
		min: 1,
		product: "Standard SSD Managed Disks",
	},
	Standard_LRS: { letter: "S", min: 4, product: "Standard HDD Managed Disks" },
};

/** Billed disk tiers: tier number and the largest size it covers (GiB). */
const DISK_TIERS: readonly [number, number][] = [
	[1, 4],
	[2, 8],
	[3, 16],
	[4, 32],
	[6, 64],
	[10, 128],
	[15, 256],
	[20, 512],
	[30, 1024],
	[40, 2048],
	[50, 4096],
	[60, 8192],
	[70, 16_384],
	[80, 32_767],
];

/** The billed tier of a managed disk ("E6 LRS"), or null for an unknown type or size. */
export function diskTier(sku: string, gb: number): string | null {
	const type = DISK_PRODUCTS[sku];
	if (!(type && Number.isFinite(gb) && gb > 0)) {
		return null;
	}
	const tier = DISK_TIERS.find(([n, max]) => n >= type.min && gb <= max);
	return tier ? `${type.letter}${tier[0]} LRS` : null;
}

const newest = (rows: RetailPrice[]): RetailPrice | undefined =>
	[...rows].sort((a, b) =>
		(b.effectiveStartDate ?? "").localeCompare(a.effectiveStartDate ?? "")
	)[0];

/** The pay-as-you-go Linux hourly price of a VM size among price rows, or null. */
export function vmHourly(rows: RetailPrice[]): number | null {
	const linux = rows.filter(
		(r) =>
			r.type === "Consumption" &&
			r.unitOfMeasure === "1 Hour" &&
			!EXCLUDED_PRODUCT_RE.test(r.productName ?? "") &&
			!EXCLUDED_SKU_RE.test(`${r.skuName ?? ""} ${r.meterName ?? ""}`) &&
			typeof r.retailPrice === "number" &&
			r.retailPrice > 0
	);
	return newest(linux)?.retailPrice ?? null;
}

/** The monthly price of a disk tier ("E6 LRS") among price rows, or null. */
export function diskMonthly(rows: RetailPrice[], tier: string): number | null {
	const disk = rows.filter(
		(r) =>
			r.type === "Consumption" &&
			r.meterName === `${tier} Disk` &&
			r.unitOfMeasure === "1/Month" &&
			typeof r.retailPrice === "number" &&
			r.retailPrice > 0
	);
	return newest(disk)?.retailPrice ?? null;
}

const quoted = (value: string): string => {
	if (!NAME_RE.test(value.replaceAll(" ", "_"))) {
		throw new Error(`Not a price list name: ${JSON.stringify(value)}`);
	}
	return `'${value}'`;
};

/** Every row of one filtered query (all pages). */
async function query(filter: string): Promise<RetailPrice[]> {
	const rows: RetailPrice[] = [];
	let next: string | null | undefined =
		`${PRICES_URL}?api-version=${API_VERSION}&$filter=${encodeURIComponent(filter)}`;
	for (let page = 0; next && page < MAX_PAGES; page += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each page names the next
		const res: Response = await fetch(next, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) {
			throw new Error(`Azure Retail Prices failed (${res.status})`);
		}
		const body = (await res.json()) as {
			Items?: RetailPrice[];
			NextPageLink?: string | null;
		};
		rows.push(...(body.Items ?? []));
		next = body.NextPageLink?.startsWith(PRICES_URL) ? body.NextPageLink : null;
	}
	return rows;
}

/** Hourly US dollar price of a VM size in a region; throws when there is none. */
export async function fetchVmHourly(
	region: string,
	size: string
): Promise<number> {
	const rows = await query(
		`serviceName eq 'Virtual Machines' and priceType eq 'Consumption' and armRegionName eq ${quoted(region)} and armSkuName eq ${quoted(size)}`
	);
	const price = vmHourly(rows);
	if (price === null) {
		throw new Error(`No Azure price for ${size} in ${region}`);
	}
	return price;
}

/** Monthly US dollar price of a managed disk in a region; throws when there is none. */
export async function fetchDiskMonthly(
	region: string,
	sku: string,
	gb: number
): Promise<number> {
	const tier = diskTier(sku, gb);
	const product = DISK_PRODUCTS[sku]?.product;
	if (!(tier && product)) {
		throw new Error(`Unknown disk ${sku} of ${gb} GB`);
	}
	const rows = await query(
		`serviceName eq 'Storage' and priceType eq 'Consumption' and armRegionName eq ${quoted(region)} and productName eq '${product}' and skuName eq ${quoted(tier)}`
	);
	const price = diskMonthly(rows, tier);
	if (price === null) {
		throw new Error(`No Azure price for a ${tier} disk in ${region}`);
	}
	return price;
}
