import { describe, expect, test } from "bun:test";

import { hasHudBase, NO_BASE_REASON, testBase } from "../../test/base";
import { editVdf } from "./edit";
import { block, leaf } from "./model";
import { decodeText, encodeLike } from "./text";

const FILE = [
	"// TF2's comment",
	'"Resource/UI/Sample.res"',
	"{",
	'\t"Label"',
	"\t{",
	'\t\t"xpos"\t\t"c-50"\t[$WIN32] // left of centre',
	'\t\t"xpos"\t\t"32"\t[$X360]',
	'\t\tfont\t\t"Small"',
	"\t}",
	'\t"Inline" { "wide" 10 }',
	"}",
	"",
].join("\r\n");

const edit = (...changes: Parameters<typeof editVdf>[1]) =>
	editVdf(FILE, changes, "sample.res");

describe("editVdf", () => {
	test("replaces a value where it stands and keeps every other byte", () => {
		expect(edit(block("label", [leaf("XPOS", "r10")]))).toBe(
			FILE.replace('"c-50"', '"r10"')
		);
	});

	test("leaves the file alone when nothing differs", () => {
		expect(edit(block("Label", [leaf("font", "Small")]))).toBe(FILE);
		expect(edit()).toBe(FILE);
	});

	test("adds a missing key at the end of its block", () => {
		expect(edit(block("Label", [leaf("tall", "9")]))).toBe(
			FILE.replace('\t\t"Small"\r\n', '\t\t"Small"\r\n\t\t"tall"\t\t"9"\r\n')
		);
		expect(edit(block("Inline", [leaf("tall", "9")]))).toContain(
			'{ "wide" 10 "tall"\t\t"9" }'
		);
	});

	test("adds a panel the file does not have", () => {
		expect(edit(block("New", [leaf("xpos", "1")]))).toBe(
			FILE.replace(
				"10 }\r\n",
				'10 }\r\n\t"New"\r\n\t{\r\n\t\t"xpos"\t\t"1"\r\n\t}\r\n'
			)
		);
	});

	test("covers every platform when TF2 sets a key on one only", () => {
		const text = '"a"\n{\n\t"x"\t"1"\t[$LINUX]\n}\n';
		expect(editVdf(text, [leaf("x", "2")], "a")).toBe(
			'"a"\n{\n\t"x"\t"2"\t[$LINUX]\n\t"x"\t\t"2"\n}\n'
		);
	});

	test("a panel listed twice gets the value in both, a new key in the first", () => {
		const text = '"a"\n{\n\tp\n\t{\n\t\tx 1\n\t}\n\tp\n\t{\n\t\tx 2\n\t}\n}\n';
		expect(
			editVdf(text, [block("p", [leaf("x", "3"), leaf("y", "4")])], "a")
		).toBe(
			'"a"\n{\n\tp\n\t{\n\t\tx "3"\n\t\t"y"\t\t"4"\n\t}\n\tp\n\t{\n\t\tx "3"\n\t}\n}\n'
		);
	});

	test("gives a file of only #base lines a root of its own", () => {
		expect(
			editVdf('#base "b.res"\n', [block("p", [leaf("x", "3")])], "a.res")
		).toBe('#base "b.res"\n"a.res"\n{\n\t"p"\n\t{\n\t\t"x"\t\t"3"\n\t}\n}\n');
	});
});

describe("encodeLike", () => {
	test("keeps the byte order mark and encoding of the original", () => {
		for (const bytes of [
			new Uint8Array([0x61, 0xc3, 0xa9]),
			new Uint8Array([0xef, 0xbb, 0xbf, 0x61]),
			new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0xe9, 0x00]),
		]) {
			expect(encodeLike(bytes, decodeText(bytes))).toEqual(bytes);
		}
	});

	test.skipIf(!hasHudBase)(
		`every TF2 file comes back byte for byte (${NO_BASE_REASON})`,
		() => {
			const base = testBase();
			const lost = base.paths().filter((path) => {
				const bytes = base.bytes(path) ?? new Uint8Array();
				const back = encodeLike(bytes, decodeText(bytes));
				return Buffer.compare(bytes, back) !== 0;
			});
			expect(lost).toEqual([]);
		}
	);
});
