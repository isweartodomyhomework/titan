import { describe, expect, test } from "bun:test";

import {
	checkMerchants,
	fillLine,
	MERCHANT_EVENTS,
	MERCHANT_IDS,
	MERCHANTS,
	merchantById,
	pickOne,
	placeholdersOf,
} from "./merchants";
import data from "./merchants.json";

describe("merchants.json", () => {
	test("is valid", () => {
		expect(checkMerchants(data)).toEqual([]);
	});

	test("lists each merchant once, on its own page", () => {
		expect(MERCHANTS.map((merchant) => merchant.id).sort()).toEqual(
			[...MERCHANT_IDS].sort()
		);
		expect(merchantById("quartermaster")).toMatchObject({
			class: "engineer",
			page: "supply",
		});
		expect(merchantById("broker")).toMatchObject({
			class: "spy",
			page: "market",
		});
		expect(merchantById("handler")).toMatchObject({
			class: "sniper",
			page: "contracts",
		});
	});

	test("has lines for every event, using only its placeholders", () => {
		for (const id of MERCHANT_IDS) {
			const events: Record<string, readonly string[]> = MERCHANT_EVENTS[id];
			const onScreen = merchantById(id).lines.onScreen;
			expect(Object.keys(onScreen).sort()).toEqual(Object.keys(events).sort());
			for (const [event, allowed] of Object.entries(events)) {
				const used = new Set(
					(onScreen[event] ?? []).flatMap((line) => placeholdersOf(line))
				);
				for (const key of used) {
					expect(allowed).toContain(key);
				}
			}
		}
	});

	test("has no repeated lines", () => {
		for (const merchant of MERCHANTS) {
			const { greeting, interaction, onScreen, secret } = merchant.lines;
			const all = [
				...greeting,
				...secret,
				...Object.values(interaction).flat(),
				...Object.values(onScreen).flat(),
			];
			expect(new Set(all).size).toBe(all.length);
		}
	});
});

describe("checkMerchants", () => {
	const broken = () => structuredClone(data) as { merchants: unknown[] };

	test("flags an unknown placeholder and a missing event", () => {
		const file = broken();
		const first = file.merchants[0] as {
			lines: { onScreen: Record<string, string[]> };
		};
		first.lines.onScreen.dailyDrop = ["Today it is {thing}."];
		first.lines.onScreen.empty = [];
		const problems = checkMerchants(file);
		expect(problems).toContain(
			"quartermaster.lines.onScreen.dailyDrop[0]: unknown placeholder {thing}"
		);
		expect(problems).toContain(
			"quartermaster.lines.onScreen.empty: needs at least one line"
		);
	});

	test("flags a missing or doubled merchant", () => {
		const file = broken();
		file.merchants[2] = file.merchants[1];
		const problems = checkMerchants(file);
		expect(problems).toContain("broker: listed 2 times");
		expect(problems).toContain("handler: listed 0 times");
	});

	test("flags a placeholder in a greeting", () => {
		const file = broken();
		const first = file.merchants[0] as { lines: { greeting: string[] } };
		first.lines.greeting = ["Howdy, {name}."];
		expect(checkMerchants(file)).toContain(
			"quartermaster.lines.greeting[0]: unknown placeholder {name}"
		);
	});
});

describe("fillLine", () => {
	test("fills known placeholders and keeps unknown ones", () => {
		expect(
			fillLine("{item} for {price}, {who}?", {
				item: "Mann Co. Supply Crate Key",
				price: "$2.49 credits",
			})
		).toBe("Mann Co. Supply Crate Key for $2.49 credits, {who}?");
	});
});

describe("pickOne", () => {
	test("picks by the random source", () => {
		expect(pickOne(["a", "b", "c"], () => 0)).toBe("a");
		expect(pickOne(["a", "b", "c"], () => 0.99)).toBe("c");
		expect(() => pickOne([])).toThrow();
	});
});
