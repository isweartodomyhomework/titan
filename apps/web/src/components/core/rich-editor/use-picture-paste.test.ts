/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { createPlateEditor } from "platejs/react";

import {
	basePlugins,
	markdownToValue,
	valueToMarkdown,
} from "@/components/core/rich-editor/markdown";
import { insertPictures } from "@/components/core/rich-editor/use-picture-paste";

const A = "https://media.example.com/uploads/a.webp";
const B = "https://media.example.com/uploads/b.webp";

const open = (markdown: string) =>
	createPlateEditor({ plugins: basePlugins, value: markdownToValue(markdown) });
const text = (editor: ReturnType<typeof open>) =>
	valueToMarkdown(editor.children).trimEnd();

/** The caret at the end of paragraph `line`. */
const caretAt = (editor: ReturnType<typeof open>, line: number) => {
	editor.tf.select(editor.api.end([line]));
	return editor.selection;
};

describe("pictures put into the text", () => {
	test("an empty post: the picture, then a line to go on typing", () => {
		const editor = open("");
		insertPictures(editor, [A], caretAt(editor, 0));
		expect(text(editor)).toBe(`![](${A})`);
		expect(editor.children).toHaveLength(2);
		expect(editor.selection?.focus.path[0]).toBe(1);
	});

	test("in the middle: below the line of the caret, in their order", () => {
		const editor = open("one\n\ntwo");
		insertPictures(editor, [A, B], caretAt(editor, 0));
		expect(text(editor)).toBe(`one\n\n![](${A})\n\n![](${B})\n\ntwo`);
		expect(editor.selection?.focus.path[0]).toBe(3);
	});

	test("the writer went on elsewhere: the caret stays there", () => {
		const editor = open("one\n\ntwo");
		const at = caretAt(editor, 0);
		caretAt(editor, 1);
		insertPictures(editor, [A], at);
		expect(text(editor)).toBe(`one\n\n![](${A})\n\ntwo`);
		// Still at the end of "two", one line further down.
		expect(editor.selection?.focus).toEqual({ offset: 3, path: [2, 0] });
	});

	test("no place, or one that is gone: at the end", () => {
		const editor = open("one");
		insertPictures(editor, [A], null);
		expect(text(editor)).toBe(`one\n\n![](${A})`);
		const shorter = open("one");
		const gone = { offset: 0, path: [7, 0] };
		insertPictures(shorter, [A], { anchor: gone, focus: gone });
		expect(text(shorter)).toBe(`one\n\n![](${A})`);
	});
});
