import { describe, expect, test } from "bun:test";

import { foldReplies, moreRepliesLabel } from "./reply-fold";

const replies = (n: number) =>
	Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}` }));
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
const none: ReadonlySet<string> = new Set();

describe("foldReplies", () => {
	test("no replies: nothing shown, no fold", () => {
		const fold = foldReplies({ mine: none, opened: undefined, replies: [] });
		expect(fold.shown).toEqual([]);
		expect(fold.label).toBeNull();
	});

	test("two or fewer replies all show, with no fold", () => {
		for (const n of [1, 2]) {
			const fold = foldReplies({
				mine: none,
				opened: undefined,
				replies: replies(n),
			});
			expect(fold.shown).toHaveLength(n);
			expect(fold.hidden).toBe(0);
			expect(fold.label).toBeNull();
		}
	});

	test("the first two show and the rest fold behind View N more", () => {
		const fold = foldReplies({
			mine: none,
			opened: undefined,
			replies: replies(5),
		});
		expect(ids(fold.shown)).toEqual(["r1", "r2"]);
		expect(fold.hidden).toBe(3);
		expect(fold.label).toBe("View 3 more replies");
		expect(fold.next).toBe(10);
	});

	test("one folded reply reads in the singular", () => {
		const fold = foldReplies({
			mine: none,
			opened: undefined,
			replies: replies(3),
		});
		expect(fold.label).toBe("View 1 more reply");
		expect(moreRepliesLabel(2)).toBe("View 2 more replies");
	});

	test("each tap opens ten more, then Hide replies folds back to two", () => {
		const all = replies(25);
		let opened: number | undefined;
		const seen: [number, string | null][] = [];
		for (let tap = 0; tap < 4; tap += 1) {
			const fold = foldReplies({ mine: none, opened, replies: all });
			seen.push([fold.shown.length, fold.label]);
			opened = fold.next;
		}
		expect(seen).toEqual([
			[2, "View 23 more replies"],
			[12, "View 13 more replies"],
			[22, "View 3 more replies"],
			[25, "Hide replies"],
		]);
		// The fourth tap was Hide replies: back to the first two.
		expect(opened).toBe(0);
		const folded = foldReplies({ mine: none, opened, replies: all });
		expect(folded.shown).toHaveLength(2);
		expect(folded.label).toBe("View 23 more replies");
	});

	test("the viewer's own new reply shows even in a folded group", () => {
		const fold = foldReplies({
			mine: new Set(["r5"]),
			opened: undefined,
			replies: replies(5),
		});
		expect(ids(fold.shown)).toEqual(["r1", "r2", "r5"]);
		expect(fold.label).toBe("View 2 more replies");
	});

	test("a group whose only folded reply is the viewer's own has no fold", () => {
		const fold = foldReplies({
			mine: new Set(["r3"]),
			opened: undefined,
			replies: replies(3),
		});
		expect(fold.shown).toHaveLength(3);
		expect(fold.label).toBeNull();
	});

	test("a linked reply opens its whole group until the fold is tapped", () => {
		const all = replies(8);
		const linked = foldReplies({
			linked: "comment-r7",
			mine: none,
			opened: undefined,
			replies: all,
		});
		expect(linked.shown).toHaveLength(8);
		expect(linked.label).toBe("Hide replies");
		const hidden = foldReplies({
			linked: "comment-r7",
			mine: none,
			opened: linked.next,
			replies: all,
		});
		expect(hidden.shown).toHaveLength(2);
	});

	test("a link to another group leaves this one folded", () => {
		const fold = foldReplies({
			linked: "comment-elsewhere",
			mine: none,
			opened: undefined,
			replies: replies(4),
		});
		expect(fold.shown).toHaveLength(2);
	});
});
