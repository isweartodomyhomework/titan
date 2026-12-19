// Reads what the game servers cost from Azure Cost Management (titantf/titan#954).
//
// A service principal with two read-only roles on the game-server resource
// groups (Cost Management Reader and Reader) signs in with client
// credentials. For each scope (a resource group) it reads:
//   - the cost billed so far this month, per resource (Cost Management query),
//   - the month-end forecast (Cost Management forecast),
//   - the virtual machines, their network cards and public addresses, so each
//     resource's cost lands on the machine that owns it.
// The figures are matched to game servers by public address when they are
// read (./costs.ts), so a new server on a new machine shows up by itself.
//
// The credential lives in the API's environment only, read on each call and
// not in .env.schema (all optional; unset = no cost read, the card hides):
//   AZURE_COST_TENANT_ID, AZURE_COST_CLIENT_ID, AZURE_COST_CLIENT_SECRET
//   AZURE_COST_SCOPES   comma-separated /subscriptions/<id>/resourceGroups/<name>

const LOGIN = "https://login.microsoftonline.com";
const ARM = "https://management.azure.com";
const COST_API = "2023-11-01";
const COMPUTE_API = "2024-07-01";
const NETWORK_API = "2024-05-01";
const TIMEOUT_MS = 30_000;
/** Pages followed per list, so a runaway nextLink cannot loop forever. */
const MAX_PAGES = 20;
/** Seconds waited once when Cost Management says it is busy (429). */
const BUSY_WAIT_S = 30;
const SCOPE_RE = /^\/subscriptions\/[\w-]+\/resourceGroups\/[\w.()-]+$/i;
const TRAILING_SLASHES_RE = /\/+$/u;

export interface AzureCostConfig {
	clientId: string;
	clientSecret: string;
	scopes: string[];
	tenantId: string;
}

/** The credential from the environment, or null when any part is missing. */
export function azureCostConfig(
	env: Partial<
		Record<
			| "AZURE_COST_CLIENT_ID"
			| "AZURE_COST_CLIENT_SECRET"
			| "AZURE_COST_SCOPES"
			| "AZURE_COST_TENANT_ID",
			string | undefined
		>
	> = process.env
): AzureCostConfig | null {
	const tenantId = env.AZURE_COST_TENANT_ID?.trim() ?? "";
	const clientId = env.AZURE_COST_CLIENT_ID?.trim() ?? "";
	const clientSecret = env.AZURE_COST_CLIENT_SECRET?.trim() ?? "";
	const scopes = (env.AZURE_COST_SCOPES ?? "")
		.split(",")
		.map((s) => s.trim().replace(TRAILING_SLASHES_RE, ""))
		.filter((s) => SCOPE_RE.test(s));
	if (!(tenantId && clientId && clientSecret && scopes.length > 0)) {
		return null;
	}
	return { clientId, clientSecret, scopes, tenantId };
}

/** One virtual machine and every resource id that belongs to it (lower case). */
export interface AzureMachine {
	location: string;
	name: string;
	/** Disks, network cards and public address resources of the machine. */
	ownedIds: string[];
	publicIps: string[];
	/** The machine's own id: its extensions are ids under it. */
	vmId: string;
}

export interface ScopeCost {
	/** Cost so far this month by resource id (lower case), major units. */
	byResource: Map<string, number>;
	currency: string;
	/** Month-end forecast, major units; null when Azure gave none. */
	forecast: number | null;
	machines: AzureMachine[];
}

export class AzureCostError extends Error {
	readonly status: number;
	constructor(message: string, status: number) {
		super(message);
		this.name = "AzureCostError";
		this.status = status;
	}
}

/* ------------------------------ response parsing ---------------------------- */

interface QueryResult {
	columns?: { name?: string; type?: string }[];
	nextLink?: string | null;
	rows?: unknown[][];
}

/** Where the cost, resource id, date and currency sit in a result's rows. */
function columnsOf(result: QueryResult) {
	const names = (result.columns ?? []).map((c) => (c.name ?? "").toLowerCase());
	const types = (result.columns ?? []).map((c) => (c.type ?? "").toLowerCase());
	const cost = names.findIndex(
		(n, i) => types[i] === "number" && n !== "usagedate"
	);
	return {
		cost,
		currency: names.indexOf("currency"),
		resource: names.indexOf("resourceid"),
	};
}

/** Cost per resource id from Cost Management query results (all pages). */
export function costByResource(results: QueryResult[]): {
	byResource: Map<string, number>;
	currency: string;
} {
	const byResource = new Map<string, number>();
	let currency = "";
	for (const result of results) {
		const at = columnsOf(result);
		if (at.cost < 0) {
			continue;
		}
		for (const row of result.rows ?? []) {
			const cost = Number(row[at.cost]);
			if (!Number.isFinite(cost)) {
				continue;
			}
			const id = at.resource >= 0 ? String(row[at.resource] ?? "") : "";
			const key = id.toLowerCase();
			byResource.set(key, (byResource.get(key) ?? 0) + cost);
			if (!currency && at.currency >= 0) {
				currency = String(row[at.currency] ?? "").toUpperCase();
			}
		}
	}
	return { byResource, currency };
}

/** The month total of a forecast result (actual days plus forecast days). */
export function forecastTotal(result: QueryResult): number | null {
	const at = columnsOf(result);
	const rows = result.rows ?? [];
	if (at.cost < 0 || rows.length === 0) {
		return null;
	}
	let total = 0;
	for (const row of rows) {
		const cost = Number(row[at.cost]);
		if (Number.isFinite(cost)) {
			total += cost;
		}
	}
	return total;
}

interface ArmVm {
	id?: string;
	location?: string;
	name?: string;
	properties?: {
		storageProfile?: {
			dataDisks?: { managedDisk?: { id?: string } }[];
			osDisk?: { managedDisk?: { id?: string } };
		};
	};
}

interface ArmNic {
	id?: string;
	properties?: {
		ipConfigurations?: {
			properties?: { publicIPAddress?: { id?: string } };
		}[];
		virtualMachine?: { id?: string };
	};
}

interface ArmPublicIp {
	id?: string;
	properties?: { ipAddress?: string };
}

const lower = (id: string | undefined) => (id ?? "").toLowerCase();

/** Adds a machine's network cards and public addresses to `owned` / `ips`. */
function addNetwork(
	vmId: string,
	nics: ArmNic[],
	ipOf: Map<string, string>,
	owned: Set<string>,
	ips: Set<string>
): void {
	for (const nic of nics) {
		if (lower(nic.properties?.virtualMachine?.id) !== vmId) {
			continue;
		}
		owned.add(lower(nic.id));
		for (const conf of nic.properties?.ipConfigurations ?? []) {
			const pip = lower(conf.properties?.publicIPAddress?.id);
			if (!pip) {
				continue;
			}
			owned.add(pip);
			const ip = ipOf.get(pip);
			if (ip) {
				ips.add(ip);
			}
		}
	}
}

/** Each machine with its disks, network cards and public addresses. */
export function machinesOf(
	vms: ArmVm[],
	nics: ArmNic[],
	publicIps: ArmPublicIp[]
): AzureMachine[] {
	const ipOf = new Map(
		publicIps.map((p) => [lower(p.id), p.properties?.ipAddress ?? ""])
	);
	return vms
		.filter((vm) => vm.id)
		.map((vm) => {
			const vmId = lower(vm.id);
			const storage = vm.properties?.storageProfile;
			const disks = [
				storage?.osDisk?.managedDisk?.id,
				...(storage?.dataDisks ?? []).map((d) => d.managedDisk?.id),
			];
			const owned = new Set(disks.map(lower).filter(Boolean));
			const ips = new Set<string>();
			addNetwork(vmId, nics, ipOf, owned, ips);
			return {
				location: vm.location ?? "",
				name: vm.name ?? "",
				ownedIds: [...owned],
				publicIps: [...ips],
				vmId,
			};
		});
}

/**
 * Splits the cost per resource between the machines that own the resources;
 * what no machine owns (network, storage accounts) is shared.
 */
export function attributeCosts(
	byResource: Map<string, number>,
	machines: AzureMachine[]
): { machine: Map<string, number>; shared: number } {
	const owner = new Map<string, string>();
	for (const m of machines) {
		owner.set(m.vmId, m.vmId);
		for (const id of m.ownedIds) {
			owner.set(id, m.vmId);
		}
	}
	const machine = new Map<string, number>(machines.map((m) => [m.vmId, 0]));
	let shared = 0;
	for (const [id, cost] of byResource) {
		const vm =
			owner.get(id) ?? machines.find((m) => id.startsWith(`${m.vmId}/`))?.vmId;
		if (vm) {
			machine.set(vm, (machine.get(vm) ?? 0) + cost);
		} else {
			shared += cost;
		}
	}
	return { machine, shared };
}

/* ---------------------------------- calls ---------------------------------- */

async function signIn(config: AzureCostConfig): Promise<string> {
	const res = await fetch(
		`${LOGIN}/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/token`,
		{
			body: new URLSearchParams({
				client_id: config.clientId,
				client_secret: config.clientSecret,
				grant_type: "client_credentials",
				scope: `${ARM}/.default`,
			}),
			method: "POST",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		}
	);
	const body = (await res.json().catch(() => ({}))) as {
		access_token?: string;
	};
	if (!(res.ok && body.access_token)) {
		// The reply can name the app; never the secret. Keep only the status.
		throw new AzureCostError(
			`Azure sign-in failed (${res.status})`,
			res.status
		);
	}
	return body.access_token;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function arm<T>(
	token: string,
	url: string,
	body?: unknown,
	retried = false
): Promise<T> {
	const res = await fetch(url.startsWith("http") ? url : `${ARM}${url}`, {
		body: body === undefined ? undefined : JSON.stringify(body),
		headers: {
			authorization: `Bearer ${token}`,
			"content-type": "application/json",
		},
		method: body === undefined ? "GET" : "POST",
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (res.status === 429 && !retried) {
		const wait = Number(res.headers.get("retry-after")) || BUSY_WAIT_S;
		await sleep(Math.min(wait, 60) * 1000);
		return arm<T>(token, url, body, true);
	}
	if (!res.ok) {
		const path = new URL(res.url || `${ARM}${url}`).pathname
			.split("/providers/")
			.pop();
		throw new AzureCostError(
			`Azure ${path ?? "call"} failed (${res.status})`,
			res.status
		);
	}
	return (await res.json()) as T;
}

/** Every page of a list call (`value` + `nextLink`). */
async function listAll<T>(token: string, url: string): Promise<T[]> {
	const items: T[] = [];
	let next: string | null | undefined = url;
	for (let page = 0; next && page < MAX_PAGES; page += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each page names the next
		const body: { nextLink?: string | null; value?: T[] } = await arm(
			token,
			next
		);
		items.push(...(body.value ?? []));
		next = body.nextLink;
	}
	return items;
}

const AGGREGATION = { totalCost: { function: "Sum", name: "Cost" } };

async function queryPages(
	token: string,
	scope: string,
	body: unknown
): Promise<QueryResult[]> {
	const pages: QueryResult[] = [];
	let url: string | null | undefined =
		`${scope}/providers/Microsoft.CostManagement/query?api-version=${COST_API}`;
	for (let page = 0; url && page < MAX_PAGES; page += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each page names the next
		const res: { properties?: QueryResult } = await arm(token, url, body);
		pages.push(res.properties ?? {});
		url = res.properties?.nextLink;
	}
	return pages;
}

async function forecastOf(
	token: string,
	scope: string,
	from: Date,
	to: Date
): Promise<number | null> {
	try {
		const res: { properties?: QueryResult } = await arm(
			token,
			`${scope}/providers/Microsoft.CostManagement/forecast?api-version=${COST_API}`,
			{
				dataset: { aggregation: AGGREGATION, granularity: "Daily" },
				includeActualCost: true,
				includeFreshPartialCost: false,
				timePeriod: { from: from.toISOString(), to: to.toISOString() },
				timeframe: "Custom",
				type: "ActualCost",
			}
		);
		return forecastTotal(res.properties ?? {});
	} catch (error) {
		// A new month or a new scope can have too little history to forecast:
		// ./costs.ts projects the month from the cost so far instead.
		if (error instanceof AzureCostError && error.status < 500) {
			return null;
		}
		throw error;
	}
}

/** Cost so far, forecast and machines of one resource group. */
export async function readScope(
	token: string,
	scope: string,
	month: { end: Date; start: Date }
): Promise<ScopeCost> {
	const [pages, forecast, vms, nics, ips] = await Promise.all([
		queryPages(token, scope, {
			dataset: {
				aggregation: AGGREGATION,
				granularity: "None",
				grouping: [{ name: "ResourceId", type: "Dimension" }],
			},
			timeframe: "MonthToDate",
			type: "ActualCost",
		}),
		forecastOf(token, scope, month.start, month.end),
		listAll<ArmVm>(
			token,
			`${scope}/providers/Microsoft.Compute/virtualMachines?api-version=${COMPUTE_API}`
		),
		listAll<ArmNic>(
			token,
			`${scope}/providers/Microsoft.Network/networkInterfaces?api-version=${NETWORK_API}`
		),
		listAll<ArmPublicIp>(
			token,
			`${scope}/providers/Microsoft.Network/publicIPAddresses?api-version=${NETWORK_API}`
		),
	]);
	const { byResource, currency } = costByResource(pages);
	return {
		byResource,
		currency,
		forecast,
		machines: machinesOf(vms, nics, ips),
	};
}

/** Signs in and reads every scope, one after the other (Cost Management limits). */
export async function readAzureCosts(
	config: AzureCostConfig,
	month: { end: Date; start: Date }
): Promise<ScopeCost[]> {
	const token = await signIn(config);
	const out: ScopeCost[] = [];
	for (const scope of config.scopes) {
		// biome-ignore lint/performance/noAwaitInLoops: Cost Management throttles parallel queries
		out.push(await readScope(token, scope, month));
	}
	return out;
}
