import type { StartupMeta } from "@hype/contracts/support";

import { siteHref } from "@/lib/shared";

/** Refresh the prices every five minutes; give up after five seconds. */
const REVALIDATE_SECONDS = 300;
const TIMEOUT_MS = 5000;

const money = new Intl.NumberFormat("en-US", {
	currency: "USD",
	style: "currency",
});

type Plan = StartupMeta["plans"][number];

const isPlan = (p: Partial<Plan> | null): p is Plan =>
	typeof p?.cents === "number" &&
	typeof p.months === "number" &&
	typeof p.id === "string";

async function loadPrices(): Promise<StartupMeta | null> {
	try {
		const res = await fetch(siteHref("/api/support/startups/meta"), {
			headers: { accept: "application/json" },
			next: { revalidate: REVALIDATE_SECONDS },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) {
			return null;
		}
		const meta = (await res.json()) as Partial<StartupMeta>;
		const ok =
			typeof meta.hosting?.name === "string" &&
			Array.isArray(meta.plans) &&
			meta.plans.every(isPlan);
		return ok ? (meta as StartupMeta) : null;
	} catch {
		return null;
	}
}

const priceOf = (p: Plan) =>
	p.keys ? (
		<>
			<strong>{money.format(p.cents / 100)}</strong> or{" "}
			<strong>{p.keys} keys</strong>
		</>
	) : (
		<strong>{money.format(p.cents / 100)}</strong>
	);

/**
 * The sponsored server price table, live from the site API
 * (GET /api/support/startups/meta, titantf/titan#672): the Alchemy hosting
 * plan's monthly price times the months, keys at the current key price.
 */
export async function SponsoredPrices() {
	const meta = await loadPrices();
	if (!meta) {
		return (
			<p>
				Prices could not be loaded right now. The{" "}
				<a href={siteHref("/servers/sponsored/order")}>order page</a> always
				shows today&apos;s price.
			</p>
		);
	}
	const gb = Math.round(meta.hosting.memoryMb / 1024);
	return (
		<>
			<table>
				<thead>
					<tr>
						<th>Plan</th>
						<th>Price</th>
						<th>Covers</th>
					</tr>
				</thead>
				<tbody>
					{meta.plans.map((p) => (
						<tr key={p.id}>
							<td>{p.id}</td>
							<td>{priceOf(p)}</td>
							<td>
								{p.months} {p.months === 1 ? "month" : "months"}
							</td>
						</tr>
					))}
				</tbody>
			</table>
			<p>
				Your server runs on the <strong>{meta.hosting.name}</strong> hosting
				plan ({gb} GB of memory). These are today&apos;s prices.
			</p>
		</>
	);
}
