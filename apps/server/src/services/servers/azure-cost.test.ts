// Azure cost parsing and per-machine attribution (titantf/titan#954). No
// network: the replies below are shaped like Cost Management and ARM replies.
import { describe, expect, test } from "bun:test";

import {
	attributeCosts,
	azureCostConfig,
	costByResource,
	forecastTotal,
	machinesOf,
} from "./azure-cost";
import { combineScopes, monthRange, projectMonth } from "./cost-sync";

const RG = "/subscriptions/0000-1111/resourceGroups/titan-game";
const VM = `${RG}/providers/Microsoft.Compute/virtualMachines/game-hk-1`;
const DISK = `${RG}/providers/Microsoft.Compute/disks/game-hk-1-os`;
const NIC = `${RG}/providers/Microsoft.Network/networkInterfaces/game-hk-1-nic`;
const PIP = `${RG}/providers/Microsoft.Network/publicIPAddresses/game-hk-1-ip`;
const VNET = `${RG}/providers/Microsoft.Network/virtualNetworks/titan-vnet`;

const machines = () =>
	machinesOf(
		[
			{
				id: VM,
				location: "eastasia",
				name: "game-hk-1",
				properties: {
					storageProfile: { osDisk: { managedDisk: { id: DISK } } },
				},
			},
		],
		[
			{
				id: NIC,
				properties: {
					ipConfigurations: [{ properties: { publicIPAddress: { id: PIP } } }],
					virtualMachine: { id: VM.toUpperCase() },
				},
			},
		],
		[{ id: PIP, properties: { ipAddress: "203.0.113.7" } }]
	);

describe("azureCostConfig", () => {
	test("off unless every part is set", () => {
		expect(azureCostConfig({})).toBeNull();
		expect(
			azureCostConfig({
				AZURE_COST_CLIENT_ID: "c",
				AZURE_COST_CLIENT_SECRET: "s",
				AZURE_COST_SCOPES: "not-a-scope",
				AZURE_COST_TENANT_ID: "t",
			})
		).toBeNull();
	});

	test("keeps only resource group scopes", () => {
		expect(
			azureCostConfig({
				AZURE_COST_CLIENT_ID: " c ",
				AZURE_COST_CLIENT_SECRET: "s",
				AZURE_COST_SCOPES: `${RG}/, /subscriptions/x, ${RG}-eu`,
				AZURE_COST_TENANT_ID: "t",
			})
		).toEqual({
			clientId: "c",
			clientSecret: "s",
			scopes: [RG, `${RG}-eu`],
			tenantId: "t",
		});
	});
});

describe("Cost Management replies", () => {
	test("cost per resource across pages, ids in lower case", () => {
		const columns = [
			{ name: "Cost", type: "Number" },
			{ name: "ResourceId", type: "String" },
			{ name: "Currency", type: "String" },
		];
		const { byResource, currency } = costByResource([
			{
				columns,
				rows: [
					[12.5, VM, "USD"],
					[1.25, DISK, "USD"],
				],
			},
			{
				columns,
				rows: [
					[0.5, VM.toLowerCase(), "USD"],
					["x", NIC, "USD"],
				],
			},
		]);
		expect(currency).toBe("USD");
		expect(byResource.get(VM.toLowerCase())).toBe(13);
		expect(byResource.get(DISK.toLowerCase())).toBe(1.25);
		expect(byResource.has(NIC.toLowerCase())).toBe(false);
	});

	test("forecast: actual and forecast days add up; nothing → null", () => {
		const columns = [
			{ name: "Cost", type: "Number" },
			{ name: "UsageDate", type: "Number" },
			{ name: "CostStatus", type: "String" },
			{ name: "Currency", type: "String" },
		];
		expect(
			forecastTotal({
				columns,
				rows: [
					[10, 20_261_201, "Actual", "USD"],
					[2.5, 20_261_231, "Forecast", "USD"],
				],
			})
		).toBe(12.5);
		expect(forecastTotal({ columns, rows: [] })).toBeNull();
	});
});

describe("machines and attribution", () => {
	test("a machine owns its disk, network card and public address", () => {
		const [m] = machines();
		expect(m?.publicIps).toEqual(["203.0.113.7"]);
		expect(m?.ownedIds.sort()).toEqual(
			[DISK, NIC, PIP].map((id) => id.toLowerCase()).sort()
		);
	});

	test("what no machine owns is shared", () => {
		const byResource = new Map([
			[VM.toLowerCase(), 10],
			[`${VM.toLowerCase()}/extensions/monitor`, 0.5],
			[DISK.toLowerCase(), 2],
			[PIP.toLowerCase(), 1],
			[VNET.toLowerCase(), 3],
		]);
		const { machine, shared } = attributeCosts(byResource, machines());
		expect(machine.get(VM.toLowerCase())).toBe(13.5);
		expect(shared).toBe(3);
	});

	test("scopes add up; no forecast → projected from the days gone", () => {
		const now = new Date("2026-12-11T00:00:00Z");
		const totals = combineScopes(
			[
				{
					byResource: new Map([
						[VM.toLowerCase(), 10],
						[VNET.toLowerCase(), 2],
					]),
					currency: "USD",
					forecast: 40,
					machines: machines(),
				},
				{
					byResource: new Map([["/other", 5]]),
					currency: "USD",
					forecast: null,
					machines: [],
				},
			],
			now
		);
		expect(totals.actual).toBe(17);
		// 5 over 10 days, 31 days in December.
		expect(totals.forecast).toBeCloseTo(40 + 15.5, 5);
		expect(totals.shared).toBe(7);
		expect(totals.machines).toEqual([
			{
				cost: 10,
				location: "eastasia",
				name: "game-hk-1",
				publicIps: ["203.0.113.7"],
				serverIds: [],
			},
		]);
	});

	test("month range and projection", () => {
		const { end, next, start } = monthRange(new Date("2027-02-14T08:00:00Z"));
		expect(start.toISOString()).toBe("2027-02-01T00:00:00.000Z");
		expect(next.toISOString()).toBe("2027-03-01T00:00:00.000Z");
		expect(end.getTime()).toBe(next.getTime() - 1);
		// Never more than the whole month at the very start.
		expect(projectMonth(1, new Date("2027-02-01T01:00:00Z"))).toBe(28);
	});
});
