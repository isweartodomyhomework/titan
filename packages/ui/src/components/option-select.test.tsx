import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { groupsOf, OptionSelect } from "./option-select";

const CURRENCIES = [
	{ label: "All currencies", value: "" },
	{ label: "Gems", value: "gems" },
];
const noop = () => undefined;

describe("OptionSelect", () => {
	test("is a named button that shows the picked option, also for an empty value", () => {
		const html = renderToStaticMarkup(
			<OptionSelect
				id="currency"
				onValueChange={noop}
				options={CURRENCIES}
				value=""
			/>
		);
		expect(html).toContain('id="currency"');
		expect(html).toContain('role="combobox"');
		expect(html).toContain("All currencies");
		expect(html).not.toContain("<select");
	});

	test("shows the placeholder and blocks the form while nothing is picked", () => {
		const html = renderToStaticMarkup(
			<OptionSelect
				id="region"
				name="region"
				onValueChange={noop}
				options={[{ label: "Asia", value: "asia" }]}
				placeholder="Select a region"
				required
				value=""
			/>
		);
		expect(html).toContain("Select a region");
		const input = html.match(/<input[^>]*data-control-id="region"[^>]*>/)?.[0];
		expect(input).toContain('name="region"');
		expect(input).toContain("required");
	});

	test("keeps named groups and collects the options around them", () => {
		const fonts = {
			label: "Your fonts",
			options: [{ label: "A", value: "a" }],
		};
		expect(
			groupsOf([...CURRENCIES, fonts, { label: "B", value: "b" }])
		).toEqual([
			{ label: null, options: CURRENCIES },
			fonts,
			{ label: null, options: [{ label: "B", value: "b" }] },
		]);
	});
});
