// A Titan Core update that drops files a new pack now holds
// (src-tauri/src/content/moved.rs, mocked in src/lib/mock-packs.ts).
import { expect, test } from "@playwright/test";

import { open } from "./helpers";

test("a split pack keeps its files without an Install press", async ({
	page,
}) => {
	await open(page, "content", ["split-pack"]);
	await expect(
		page.getByText(
			"Freak Fortress is now a separate pack. Your files were kept."
		)
	).toBeVisible({ timeout: 20_000 });
	// Only `maps` is left to install.
	await expect(page.getByRole("button", { name: /^Install all/u })).toHaveText(
		/Install all \(1\)/u
	);
});
