/**
 * Where a Titan game server runs, as the short code players see ("VA",
 * "DE", "HK"): the country for Europe and Asia, the state for the US. The
 * code names the machine's place, not the players it is for: a server's
 * `region` (HK, US, EU, ...) stays the key of all grouping logic (filter tabs,
 * region pages, ping points, hop order, economy clocks, `sv_region`).
 *
 * Three programs use this file: the website (`apps/server`, `apps/web`),
 * `tools/fleet` (imports it by relative path) and the game server's
 * `setup.sh`, through `game/server/places.tsv` that `scripts/gen-sp.ts`
 * writes from `SERVER_PLACES`. So it must stay free of imports.
 */

/**
 * Host datacenter (Azure region, Alchemy/Hetzner location) to its place code.
 * No Canadian Azure regions: "CA" already stands for California.
 */
export const SERVER_PLACES: Readonly<Record<string, string>> = {
	ash: "VA",
	australiaeast: "AU",
	centralus: "IA",
	eastasia: "HK",
	eastus: "VA",
	eastus2: "VA",
	francecentral: "FR",
	fsn1: "DE",
	germanywestcentral: "DE",
	hel1: "FI",
	hil: "OR",
	italynorth: "IT",
	japaneast: "JP",
	koreacentral: "KR",
	nbg1: "DE",
	northcentralus: "IL",
	northeurope: "IE",
	norwayeast: "NO",
	polandcentral: "PL",
	sin: "SG",
	southcentralus: "TX",
	southeastasia: "SG",
	spaincentral: "ES",
	swedencentral: "SE",
	switzerlandnorth: "CH",
	uksouth: "GB",
	ukwest: "GB",
	westcentralus: "WY",
	westeurope: "NL",
	westus: "CA",
	westus2: "WA",
	westus3: "AZ",
};

/** The place code of a host datacenter (`eastus` is "VA"); "" when unknown. */
export function placeOfHost(location: string): string {
	const key = location.trim().toLowerCase();
	return Object.hasOwn(SERVER_PLACES, key) ? (SERVER_PLACES[key] ?? "") : "";
}

const PLACE_CODE = /^[A-Z]{2,3}$/;

/**
 * The place a server shows on every screen: its registry country code
 * (`GameServer.countryId`, "VA" for a server in Virginia) when that is a
 * 2 or 3 letter code, else its region, else "".
 */
export function serverPlaceCode(server: {
	countryId?: string | null;
	region?: string | null;
}): string {
	const country = (server.countryId ?? "").trim().toUpperCase();
	if (PLACE_CODE.test(country)) {
		return country;
	}
	return (server.region ?? "").trim().toUpperCase();
}
