import { expect, test } from "bun:test";

import { gameStatusText } from "./game-run";

const install = {
	customDir: "",
	gameDir: "",
	patchVersion: "9530000" as string | null,
	source: "auto" as const,
	tfDir: "",
};

test("PLAY's tooltip says where TF2 stands", () => {
	expect(gameStatusText(undefined)).toBe("Detecting TF2…");
	expect(gameStatusText({ install: null })).toBe("TF2 not found");
	expect(gameStatusText({ install })).toBe("TF2 · patch 9530000");
	expect(gameStatusText({ install: { ...install, patchVersion: null } })).toBe(
		"TF2 found"
	);
});
