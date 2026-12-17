// Turns a validated layout into the files of an installable custom HUD:
// tf/custom/<folder>/ with info.vdf and TF2's own HUD files. A file the layout
// does not change is TF2's file byte for byte; a change is written into the
// file it belongs to. Fonts and the see-through material are added when used.

import type { HudBase } from "../base/base-dir";
import { HUDLAYOUT } from "../catalogue/define";
import { normalisePath } from "../paths";
import { toVdfColour } from "../schema/colour";
import type { HudLayout, ThemeColour } from "../schema/layout";
import { hitmarkerEnabled } from "../schema/visibility";
import { editVdf } from "../vdf/edit";
import { encodeLike } from "../vdf/text";
import { editAnimations } from "./animations";
import { BaseView } from "./base-view";
import { applyElements, type ElementContext, restingColour } from "./elements";
import { loadFonts } from "./fonts";
import { infoFile } from "./info";
import { Overrides } from "./overrides";
import { PanelWriter } from "./panel-writer";
import { SchemeBuilder } from "./scheme";

/**
 * Lists of engine events next to the HUD files in resource/. They are not HUD
 * files, and an old copy in tf/custom would outlive a game update.
 */
const EVENT_LIST = /^resource\/(?:game|hltv|mod|replay|server)events\.res$/;
const REFRACT_MATERIAL = "materials/vgui/replay/thumbnails/titan_refract.vmt";
const NOT_FOLDER = /[^a-z0-9]+/g;
/**
 * NOT_FOLDER leaves no two dashes in a row, so one dash at each end is all
 * there is to strip; `-+$` would rescan every dash run of a long name.
 */
const EDGE_DASHES = /^-|-$/g;

const STATE_COLOURS: Record<
	Exclude<ThemeColour, "text" | "numbers">,
	string
> = {
	ammoLow: "TitanAmmoLow",
	healthBuffed: "TitanHealthBuff",
	healthLow: "TitanHealthLow",
	uberCharged: "TitanUberCharged",
};

export interface CompileOptions {
	base: HudBase;
	/** Uploaded font files by the layout's font id. */
	fonts?: ReadonlyMap<string, Uint8Array>;
}

export interface CompiledHud {
	/** Game paths inside the HUD folder, sorted, to their contents. */
	files: Map<string, Uint8Array>;
	/** The folder name to put in tf/custom. */
	folder: string;
}

/** A folder name tf/custom accepts on every platform. */
export function hudFolderName(name: string): string {
	const slug = name
		.toLowerCase()
		.replace(NOT_FOLDER, "-")
		.replace(EDGE_DASHES, "");
	return slug ? `${slug}-hud`.slice(0, 48) : "titan-hud";
}

/** A Refract material that shows the frame behind the viewmodel, untinted. */
const REFRACT_VMT = [
	'"Refract"',
	"{",
	'\t"%keywords"\t\t"tf"',
	'\t"$refractamount"\t"0.0"',
	'\t"$refracttint"\t"{255 255 255}"',
	'\t"$refractblur"\t"0.0"',
	'\t"$scale"\t\t"[1 1]"',
	'\t"$normalmap"\t\t"dev/flat_normal"',
	"}",
	"",
].join("\r\n");

const TRANSPARENT_PANEL = {
	ControlName: "ImagePanel",
	enabled: "1",
	fieldName: "TitanTransparentViewmodel",
	image: "replay/thumbnails/titan_refract",
	scaleImage: "1",
	tall: "480",
	visible: "1",
	wide: "f0",
	xpos: "0",
	ypos: "0",
	zpos: "-100",
};

function themeColours(
	layout: HudLayout,
	scheme: SchemeBuilder
): Partial<Record<ThemeColour, string>> {
	const names: Partial<Record<ThemeColour, string>> = {};
	const { colours } = layout.theme;
	if (colours.text) {
		names.text = scheme.colour("TanLight", toVdfColour(colours.text));
	}
	if (colours.numbers) {
		names.numbers = scheme.colour("TitanNumbers", toVdfColour(colours.numbers));
	}
	for (const [key, name] of Object.entries(STATE_COLOURS) as [
		keyof typeof STATE_COLOURS,
		string,
	][]) {
		const hex = colours[key];
		if (hex) {
			names[key] = scheme.colour(name, toVdfColour(hex));
		}
	}
	return names;
}

/** TF2's own HUD files, every one exactly as the game ships it. */
function ownFiles(base: BaseView): Map<string, Uint8Array> {
	return new Map(
		base
			.paths()
			.filter((path) => !EVENT_LIST.test(path))
			.map((path) => [path, base.bytes(path)])
	);
}

export function compileHud(
	layout: HudLayout,
	options: CompileOptions
): CompiledHud {
	const base = new BaseView(options.base);
	const out = new Overrides();
	const writer = new PanelWriter(base, out);
	const scheme = new SchemeBuilder(
		loadFonts(layout.fonts, options.fonts ?? new Map())
	);
	for (const [role, id] of Object.entries(layout.theme.fonts)) {
		if (id) {
			scheme.role(role as keyof typeof layout.theme.fonts, id);
		}
	}
	const colours = themeColours(layout, scheme);
	const ctx: ElementContext = {
		layout,
		scheme,
		writer,
		...(colours.numbers ? { numbers: colours.numbers } : {}),
	};
	applyElements(ctx);
	if (layout.toggles.transparent) {
		writer.create(
			{ file: HUDLAYOUT, panel: ["TitanTransparentViewmodel"] },
			TRANSPARENT_PANEL
		);
	}
	scheme.write(base, out);

	const folder = hudFolderName(layout.name);
	const encoder = new TextEncoder();
	const files = ownFiles(base);
	const change = (path: string, text: string) =>
		files.set(normalisePath(path), encodeLike(base.bytes(path), text));
	for (const [file, pairs] of out.files()) {
		change(file, editVdf(base.text(file), pairs, file));
	}
	const animations = editAnimations(base, {
		colours,
		hitmarker: hitmarkerEnabled(layout),
		resting: (panel) => restingColour(ctx, panel),
	});
	for (const [file, text] of animations) {
		change(file, text);
	}
	files.set("info.vdf", encoder.encode(infoFile(folder)));
	if (layout.toggles.transparent) {
		files.set(REFRACT_MATERIAL, encoder.encode(REFRACT_VMT));
	}
	for (const font of scheme.usedFiles()) {
		files.set(font.path, font.bytes);
	}
	return {
		files: new Map([...files.entries()].sort(([a], [b]) => a.localeCompare(b))),
		folder,
	};
}
