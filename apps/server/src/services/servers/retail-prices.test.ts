// Azure list prices and the monthly machine cost (titantf/titan#954). No
// network: the rows below are shaped like Azure Retail Prices API rows.
import { describe, expect, test } from "bun:test";

import { machineMonthly, monthGone, priceMachines } from "./cost-sync";
import { GAME_MACHINES } from "./game-machines";
import {
	diskMonthly,
	diskTier,
	HOURS_PER_MONTH,
	type RetailPrice,
	vmHourly,
} from "./retail-prices";

const VM_SIZE_RE = /^Standard_\w+$/;
const REGION_RE = /^[a-z0-9]+$/;

const row = (r: Partial<RetailPrice>): RetailPrice => ({
	currencyCode: "USD",
	effectiveStartDate: "2025-04-01T00:00:00Z",
	type: "Consumption",
	unitOfMeasure: "1 Hour",
	...r,
});

describe("vmHourly", () => {
	const rows = [
		row({
			productName: "Virtual Machines Dasv5 Series",
			retailPrice: 0.194,
			skuName: "Standard_D4as_v5",
		}),
		row({
			productName: "Virtual Machines Dasv5 Series",
			retailPrice: 0.0359,
			skuName: "Standard_D4as_v5 Spot",
		}),
		row({
			productName: "Virtual Machines Dasv5 Series",
			retailPrice: 0.0389,
			skuName: "Standard_D4as_v5 Low Priority",
		}),
		row({
			productName: "Virtual Machines Dasv5 Series Windows",
			retailPrice: 0.378,
			skuName: "Standard_D4as_v5",
		}),
		row({
			productName: "Dasv5 Series Cloud Services",
			retailPrice: 0.378,
			skuName: "Standard_D4as_v5",
		}),
	];

	test("is the pay-as-you-go Linux price, not Spot, Low Priority, Windows or Cloud Services", () => {
		expect(vmHourly(rows)).toBe(0.194);
	});

	test("takes the newest price when the list has an old and a new one", () => {
		const newer = row({
			effectiveStartDate: "2026-11-01T00:00:00Z",
			productName: "Virtual Machines Dsv7-series Linux",
			retailPrice: 0.305,
			skuName: "Standard_D4s_v7",
		});
		expect(vmHourly([...rows, newer])).toBe(0.305);
	});

	test("is null without a Linux pay-as-you-go row", () => {
		expect(vmHourly(rows.slice(1))).toBeNull();
	});
});

describe("disks", () => {
	test("bills a disk at the tier that holds its size", () => {
		expect(diskTier("StandardSSD_LRS", 40)).toBe("E6 LRS");
		expect(diskTier("StandardSSD_LRS", 64)).toBe("E6 LRS");
		expect(diskTier("StandardSSD_LRS", 128)).toBe("E10 LRS");
		expect(diskTier("Premium_LRS", 30)).toBe("P4 LRS");
		expect(diskTier("Standard_LRS", 8)).toBe("S4 LRS");
		expect(diskTier("UltraSSD_LRS", 64)).toBeNull();
		expect(diskTier("StandardSSD_LRS", 0)).toBeNull();
	});

	test("reads the disk's own monthly meter, not mounts or operations", () => {
		const rows = [
			row({
				meterName: "E6 LRS Disk Mount",
				retailPrice: 0.55,
				unitOfMeasure: "1/Month",
			}),
			row({
				meterName: "E6 LRS Disk Operations",
				retailPrice: 0.002,
				unitOfMeasure: "10K",
			}),
			row({
				meterName: "E6 LRS Disk",
				retailPrice: 4.8,
				unitOfMeasure: "1/Month",
			}),
		];
		expect(diskMonthly(rows, "E6 LRS")).toBe(4.8);
		expect(diskMonthly(rows, "E10 LRS")).toBeNull();
	});
});

describe("machine cost", () => {
	test("is the hourly VM price for a month of hours plus the disk", () => {
		expect(HOURS_PER_MONTH).toBe(730);
		expect(machineMonthly(0.194, 4.8)).toBeCloseTo(146.42, 2);
	});

	test("asks the price list once per size and disk, and keeps each machine's region", async () => {
		const asked: string[] = [];
		const priced = await priceMachines(GAME_MACHINES, {
			disk: (region, sku, gb) => {
				asked.push(`disk ${region} ${sku} ${gb}`);
				return Promise.resolve(4.8);
			},
			vm: (region, size) => {
				asked.push(`vm ${region} ${size}`);
				return Promise.resolve(0.1);
			},
		});
		expect(priced.map((m) => m.location)).toEqual(
			GAME_MACHINES.map((m) => m.region)
		);
		expect(new Set(asked).size).toBe(asked.length);
		for (const m of priced) {
			expect(m.cost).toBeCloseTo(0.1 * 730 + 4.8, 6);
			expect(m.serverIds).toEqual([]);
		}
	});

	test("lists only titan machines, each with a size, region, disk and address", () => {
		expect(GAME_MACHINES.some((m) => m.name.startsWith("renown"))).toBe(false);
		for (const m of GAME_MACHINES) {
			expect(m.size).toMatch(VM_SIZE_RE);
			expect(m.region).toMatch(REGION_RE);
			expect(diskTier(m.disk.sku, m.disk.gb)).not.toBeNull();
			expect(m.publicIps.length).toBeGreaterThan(0);
		}
	});

	test("counts the share of the month gone", () => {
		expect(monthGone(new Date("2026-12-01T00:00:00Z"))).toBe(0);
		expect(monthGone(new Date("2026-12-16T12:00:00Z"))).toBeCloseTo(0.5, 6);
		expect(monthGone(new Date("2026-12-31T23:59:59Z"))).toBeCloseTo(1, 4);
	});
});
