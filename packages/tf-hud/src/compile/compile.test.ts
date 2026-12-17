import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	HUD_BASE_DIR,
	hasHudBase,
	NO_BASE_REASON,
	testBase,
} from "../../test/base";
import { changedFiles, seenPanel, seenValue, text } from "../../test/compiled";
import { everythingLayout } from "../../test/everything";
import { findScreen, HUD_SCREENS, partFile } from "../catalogue";
import { formatPos } from "../coords/coords";
import { HUD_PRESETS } from "../presets/presets";
import { hudLayoutSchema, type PlacementChange } from "../schema/layout";
import { findValue, isBlock } from "../vdf/model";
import { parseVdf } from "../vdf/parse";
import { readZip } from "../zip/zip";
import { compileHud, hudFolderName } from "./compile";
import { packHud } from "./package";

/** Lists of engine events, which a HUD must not freeze. */
const EVENT_LIST = /events\.res$/;
const COMMENT = /\/\/.*$/;
const XPOS_90 = /^\s*"xpos(?:_minmode)?"\s+"90"/;

function sha256(bytes: Uint8Array | undefined): string | undefined {
	return bytes && createHash("sha256").update(bytes).digest("hex");
}

function expectPlaced(
	hud: ReturnType<typeof compileHud>,
	file: string,
	panel: readonly string[],
	placement: PlacementChange | undefined
): void {
	const where = `${file}: ${panel.join("/")}`;
	const { x, y, wide, tall } = placement ?? {};
	if (!(x && y) || wide === undefined || tall === undefined) {
		throw new Error(`${where}: the layout must move it on every axis`);
	}
	const expected: Record<string, string> = {
		tall: String(tall),
		wide: String(wide),
		xpos: formatPos(x),
		ypos: formatPos(y),
	};
	const block = seenPanel(hud, file, panel) ?? [];
	const modes = block
		.filter(isBlock)
		.filter((mode) => mode.key.startsWith("if_"));
	for (const [key, value] of Object.entries(expected)) {
		expect(seenValue(hud, file, panel, key), `${where} ${key}`).toBe(value);
		const minmode = findValue(block, `${key}_minmode`);
		if (minmode !== undefined) {
			expect(minmode, `${where} ${key}_minmode`).toBe(value);
		}
		for (const mode of modes) {
			const inMode = findValue(mode.value, key);
			if (inMode !== undefined) {
				expect(inMode, `${where} ${mode.key} ${key}`).toBe(value);
			}
		}
	}
}

describe("hudFolderName", () => {
	test("makes a safe folder name", () => {
		expect(hudFolderName("My Cool HUD!")).toBe("my-cool-hud-hud");
		expect(hudFolderName("Über")).toBe("ber-hud");
		expect(hudFolderName("!!!")).toBe("titan-hud");
		expect(hudFolderName("--My -- HUD--")).toBe("my-hud-hud");
		expect(hudFolderName(`a${"-".repeat(50_000)}!`)).toBe("a-hud");
	});
});

describe.skipIf(!hasHudBase)(`compileHud (${NO_BASE_REASON})`, () => {
	const base = hasHudBase ? testBase() : undefined;
	const build = (layout: unknown) =>
		compileHud(hudLayoutSchema.parse(layout), { base: testBase() });

	test("TF2 Default downloads as TF2's own files, byte for byte", () => {
		const layout = HUD_PRESETS[0]?.layout;
		if (!layout) {
			throw new Error("No first preset");
		}
		const zip = readZip(packHud(compileHud(layout, { base: testBase() })));
		const root = "tf2-default-hud/";
		const info = zip.get(`${root}info.vdf`);
		expect(new TextDecoder().decode(info)).toContain('"ui_version"\t"3"');
		zip.delete(`${root}info.vdf`);
		// Read from disk, not through the base reader the compiler uses.
		const own = testBase()
			.paths()
			.filter((path) => !EVENT_LIST.test(path));
		expect([...zip.keys()].sort()).toEqual(
			own.map((path) => `${root}${path}`).sort()
		);
		for (const path of own) {
			expect([path, sha256(zip.get(`${root}${path}`))]).toEqual([
				path,
				sha256(readFileSync(join(HUD_BASE_DIR, path))),
			]);
		}
		for (const path of [
			"resource/clientscheme.res",
			"resource/ui/hudplayerhealth.res",
			"scripts/hudanimations_manifest.txt",
			"scripts/hudanimations_tf.txt",
			"scripts/hudlayout.res",
		]) {
			expect(own).toContain(path);
		}
	});

	for (const preset of HUD_PRESETS) {
		test(`preset ${preset.id} holds every TF2 file, changed in place, and zips`, () => {
			const hud = compileHud(preset.layout, { base: testBase() });
			const changed = changedFiles(hud);
			expect(changed.length === 0).toBe(preset.id === "tf2default");
			expect([...hud.files.keys()].filter((path) => !base?.has(path))).toEqual([
				"info.vdf",
			]);
			for (const path of changed) {
				const was = base?.read(path) ?? "";
				const now = text(hud, path);
				if (path.endsWith(".res")) {
					const doc = parseVdf(now);
					// No #base line but the ones TF2's own file has.
					expect(doc.directives).toEqual(parseVdf(was).directives);
				}
				// TF2's comments and blank lines are all still there.
				const kept = (file: string) =>
					file.split("\n").filter((line) => !line.replace(COMMENT, "").trim());
				expect(kept(now)).toEqual(kept(was));
			}
			const zip = readZip(packHud(hud));
			expect([...zip.keys()].sort()).toEqual(
				[...hud.files.keys()].map((path) => `${hud.folder}/${path}`).sort()
			);
			expect(
				new TextDecoder().decode(zip.get(`${hud.folder}/info.vdf`))
			).toContain(hud.folder);
		});
	}

	test("one change touches one file, and only its own lines", () => {
		const hud = build({
			name: "One",
			schemaVersion: 1,
			screens: {
				game: {
					elements: {
						health: {
							parts: {
								value: { placement: { x: { align: "start", offset: 90 } } },
							},
						},
					},
				},
			},
		});
		const file = "resource/ui/hudplayerhealth.res";
		expect(changedFiles(hud)).toEqual([file]);
		const was = (base?.read(file) ?? "").split("\n");
		const now = text(hud, file).split("\n");
		expect(now).toHaveLength(was.length);
		const lines = now.filter((line, index) => line !== was[index]);
		expect(lines.length).toBeGreaterThan(0);
		for (const line of lines) {
			expect(line).toMatch(XPOS_90);
		}
	});

	test("the same layout always gives the same zip", () => {
		const layout = HUD_PRESETS[1]?.layout;
		if (!layout) {
			throw new Error("No competitive preset");
		}
		expect(packHud(compileHud(layout, { base: testBase() }))).toEqual(
			packHud(compileHud(layout, { base: testBase() }))
		);
	});

	test("every moved element and part lands where TF2 reads it", () => {
		const layout = hudLayoutSchema.parse(everythingLayout());
		const hud = compileHud(layout, { base: testBase() });
		let checked = 0;
		for (const screen of HUD_SCREENS) {
			for (const def of screen.elements) {
				const style = layout.screens[screen.id]?.elements[def.id];
				for (const ref of [def, ...(def.also ?? [])]) {
					expectPlaced(hud, ref.file, ref.panel, style?.placement);
					checked += 1;
				}
				for (const part of def.parts) {
					expectPlaced(
						hud,
						partFile(def, part),
						part.panel,
						style?.parts?.[part.id]?.placement
					);
					checked += 1;
				}
			}
		}
		expect(checked).toBeGreaterThan(300);
	});

	test("drop shadows keep their distance from the label they shadow", () => {
		const layout = hudLayoutSchema.parse(everythingLayout());
		const hud = compileHud(layout, { base: testBase() });
		const ammo = findScreen("game").elements.find((def) => def.id === "ammo");
		const clip = layout.screens.game?.elements.ammo?.parts?.clip?.placement;
		expect(ammo?.partsFile).toBeDefined();
		const file = ammo?.partsFile ?? "";
		// TF2 puts AmmoInClipShadow one unit right of and below AmmoInClip.
		const delta = (pos?: { align: string; offset: number }) =>
			pos?.align === "end" ? -1 : 1;
		expect(seenValue(hud, file, ["AmmoInClipShadow"], "xpos")).toBe(
			clip?.x && formatPos({ ...clip.x, offset: clip.x.offset + delta(clip.x) })
		);
		expect(seenValue(hud, file, ["AmmoInClipShadow"], "ypos")).toBe(
			clip?.y && formatPos({ ...clip.y, offset: clip.y.offset + delta(clip.y) })
		);
		expect(seenValue(hud, file, ["AmmoInClipShadow"], "wide")).toBe(
			String(clip?.wide)
		);
	});

	test("every element setting reaches its key", () => {
		const layout = hudLayoutSchema.parse(everythingLayout());
		const hud = compileHud(layout, { base: testBase() });
		const feed = ["HudDeathNotice"];
		expect(
			seenValue(hud, "scripts/hudlayout.res", feed, "MaxDeathNotices")
		).toBe("12");
		expect(seenValue(hud, "scripts/hudlayout.res", feed, "RightJustify")).toBe(
			"1"
		);
		expect(seenValue(hud, "scripts/hudlayout.res", feed, "TeamBlue")).toBe(
			"18 171 52 255"
		);
		expect(seenValue(hud, "scripts/hudlayout.res", feed, "TextFont")).toBe(
			"Titan_TF2Build_17_500"
		);
		const damage = ["CDamageAccountPanel"];
		expect(
			seenValue(
				hud,
				"resource/ui/huddamageaccount.res",
				damage,
				"NegativeColor"
			)
		).toBe("18 171 52 255");
		expect(
			seenValue(
				hud,
				"resource/ui/huddamageaccount.res",
				damage,
				"delta_lifetime"
			)
		).toBe("10");
		for (const list of ["BluePlayerList", "RedPlayerList"]) {
			expect(
				seenValue(hud, "resource/ui/scoreboard.res", [list], "linespacing")
			).toBe("40");
		}
		expect(
			seenValue(hud, "scripts/hudlayout.res", ["TitanCrosshair"], "labelText")
		).toBe("o");
	});
});
