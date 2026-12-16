import { expect, test } from "bun:test";

import { movedNote } from "./moved-packs";

test("names the packs that took over files", () => {
	expect(movedNote([])).toBeUndefined();
	expect(movedNote([{ key: "mode-ff2", name: "Freak Fortress" }])).toBe(
		"Freak Fortress is now a separate pack. Your files were kept."
	);
	expect(
		movedNote([
			{ key: "a", name: "A" },
			{ key: "b", name: "B" },
		])
	).toBe("A and B are now separate packs. Your files were kept.");
});
