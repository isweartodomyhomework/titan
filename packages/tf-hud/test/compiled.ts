// Reads a compiled HUD the way TF2 does: the HUD folder first, then the
// game's own files, with conditions and #base applied.

import type { CompiledHud } from "../src/compile/compile";
import { findPath, findValue, type KvPair } from "../src/vdf/model";
import { resolveFile } from "../src/vdf/resolve";
import { decodeText } from "../src/vdf/text";
import { testBase } from "./base";

export function gameRead(
	hud: CompiledHud
): (path: string) => string | undefined {
	return (path) => {
		const own = hud.files.get(path);
		return own ? decodeText(own) : testBase().read(path);
	};
}

/** The HUD's files that are not TF2's own bytes, besides info.vdf. */
export function changedFiles(hud: CompiledHud): string[] {
	const base = testBase();
	return [...hud.files]
		.filter(([path, bytes]) => {
			const own = base.bytes(path);
			return path !== "info.vdf" && !(own && Buffer.compare(own, bytes) === 0);
		})
		.map(([path]) => path);
}

/** The panel's keys as the game ends up with them. */
export function seenPanel(
	hud: CompiledHud,
	file: string,
	panel: readonly string[]
): KvPair[] | undefined {
	return findPath(resolveFile(file, gameRead(hud)).pairs, panel);
}

export function seenValue(
	hud: CompiledHud,
	file: string,
	panel: readonly string[],
	key: string
): string | undefined {
	const block = seenPanel(hud, file, panel);
	return block ? findValue(block, key) : undefined;
}

export function text(hud: CompiledHud, path: string): string {
	const content = hud.files.get(path);
	if (!content) {
		throw new Error(`The HUD has no ${path}`);
	}
	return decodeText(content);
}
