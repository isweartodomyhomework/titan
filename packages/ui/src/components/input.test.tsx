import { describe, expect, spyOn, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { Command, CommandInput } from "./command";
import { Input } from "./input";
import { PlainInput, PlainTextarea } from "./plain-input";
import { Textarea } from "./textarea";

describe("Input and Textarea with a page-held value (#988)", () => {
	test("show the value, and React does not hold it (no write-back on every key)", () => {
		const error = spyOn(console, "error").mockImplementation(() => undefined);
		try {
			// A controlled box without onChange makes React warn; a steady box
			// is uncontrolled to React, so it does not.
			const input = renderToStaticMarkup(<Input id="tag" value="Supporter" />);
			const area = renderToStaticMarkup(<Textarea value="Hello" />);
			expect(input).toContain('value="Supporter"');
			expect(input).toContain('id="tag"');
			expect(area).toContain(">Hello</textarea>");
			expect(error).not.toHaveBeenCalled();
		} finally {
			error.mockRestore();
		}
	});

	test("number boxes stay plain controlled boxes", () => {
		const html = renderToStaticMarkup(
			<Input onChange={() => undefined} type="number" value={3} />
		);
		expect(html).toContain('value="3"');
		expect(html).toContain('type="number"');
	});

	test("bare boxes and the command search are steady too", () => {
		const error = spyOn(console, "error").mockImplementation(() => undefined);
		try {
			const input = renderToStaticMarkup(<PlainInput value="12" />);
			const area = renderToStaticMarkup(<PlainTextarea value="Hi" />);
			const search = renderToStaticMarkup(
				<Command>
					<CommandInput value="pyro" />
				</Command>
			);
			expect(input).toContain('value="12"');
			expect(area).toContain(">Hi</textarea>");
			expect(search).toContain("cmdk-input");
			expect(search).toContain('value="pyro"');
			expect(error).not.toHaveBeenCalled();
		} finally {
			error.mockRestore();
		}
	});
});
