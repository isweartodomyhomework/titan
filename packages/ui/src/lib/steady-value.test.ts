import { describe, expect, test } from "bun:test";

import {
	caretAfterRewrite,
	isSteadyType,
	type SteadyBox,
	syncSteadyBox,
	textOf,
} from "./steady-value";

/**
 * A box that acts like the game's MOTD panel (#988): any write to its value
 * puts the caret at the start. `type` inserts at the caret like a key does.
 */
function panelBox(start = "") {
	const doc = { activeElement: null as unknown };
	const box = {
		caret: start.length,
		ownerDocument: doc,
		text: start,
		type: "text",
		writes: 0,
		get selectionEnd() {
			return box.caret;
		},
		get value() {
			return box.text;
		},
		set value(next: string) {
			box.text = next;
			box.caret = 0;
			box.writes += 1;
		},
		setSelectionRange(_start: number, end: number) {
			box.caret = end;
		},
		focus() {
			doc.activeElement = box;
		},
		key(char: string) {
			box.text =
				box.text.slice(0, box.caret) + char + box.text.slice(box.caret);
			box.caret += char.length;
		},
	};
	box.focus();
	return box satisfies SteadyBox;
}

describe("syncSteadyBox", () => {
	test("typing 'the' stays 'the': a value the box already shows is never written", () => {
		const box = panelBox();
		for (const char of "the") {
			box.key(char);
			// The page takes the typed text as its value and renders it.
			expect(syncSteadyBox(box, box.value)).toBe(false);
		}
		expect(box.value).toBe("the");
		expect(box.caret).toBe(3);
		expect(box.writes).toBe(0);
	});

	test("the old way, writing every key back, is what typed 'eht' in the panel", () => {
		const box = panelBox();
		for (const char of "the") {
			box.key(char);
			const typed = box.value;
			box.value = typed;
		}
		expect(box.value).toBe("eht");
	});

	test("a rewritten value (hex upper-cased) keeps the caret where the key went", () => {
		const box = panelBox("FF69");
		box.setSelectionRange(2, 2);
		box.key("a");
		expect(syncSteadyBox(box, box.value.toUpperCase())).toBe(true);
		expect(box.value).toBe("FFA69");
		expect(box.caret).toBe(3);
		box.key("b");
		syncSteadyBox(box, box.value.toUpperCase());
		expect(box.value).toBe("FFAB69");
	});

	test("a '#' taken out in front keeps the caret at the end", () => {
		const box = panelBox("");
		box.key("#");
		box.key("e");
		syncSteadyBox(box, box.value.replace("#", "").toUpperCase());
		expect(box.value).toBe("E");
		expect(box.caret).toBe(1);
	});

	test("a box that is not focused takes the page's value without a caret move", () => {
		const box = panelBox("old");
		box.ownerDocument.activeElement = null;
		box.setSelectionRange(1, 1);
		expect(syncSteadyBox(box, "")).toBe(true);
		expect(box.value).toBe("");
	});

	test("email boxes take the value but never touch a caret they do not have", () => {
		const box = panelBox("a@b");
		box.type = "email";
		Object.defineProperty(box, "selectionEnd", {
			get() {
				throw new Error("no caret on email");
			},
		});
		expect(syncSteadyBox(box, "a@b.c")).toBe(true);
		expect(box.value).toBe("a@b.c");
	});
});

describe("caretAfterRewrite", () => {
	test("counts from the end and stays inside the new text", () => {
		expect(caretAfterRewrite("abc", "ABC", 3)).toBe(3);
		expect(caretAfterRewrite("#abc", "abc", 4)).toBe(3);
		expect(caretAfterRewrite("abcdef", "abc", 1)).toBe(0);
		expect(caretAfterRewrite("", "x", 0)).toBe(1);
	});
});

describe("isSteadyType and textOf", () => {
	test("text-like boxes are steady; number, date and file stay plain", () => {
		expect(isSteadyType(undefined)).toBe(true);
		expect(isSteadyType("text")).toBe(true);
		expect(isSteadyType("search")).toBe(true);
		expect(isSteadyType("email")).toBe(true);
		expect(isSteadyType("number")).toBe(false);
		expect(isSteadyType("date")).toBe(false);
		expect(isSteadyType("file")).toBe(false);
	});

	test("shows null and undefined as empty and numbers as text", () => {
		expect(textOf(null)).toBe("");
		expect(textOf(undefined)).toBe("");
		expect(textOf(42)).toBe("42");
	});
});
