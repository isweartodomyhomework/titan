// The HUD animation scripts. Colour states (overheal, low health, low ammo,
// full charge) and the hitmarker hang off events the client fires; each change
// is written into TF2's own event, in the file TF2 keeps it in.

import {
	type AnimCommand,
	type AnimEvent,
	findEvent,
	parseAnimations,
	writeAnimations,
	writeCommand,
} from "../animations/script";
import { STATE_PANELS } from "../schema/state-panels";
import {
	applySplices,
	endOfBlock,
	newlineOf,
	type Splice,
	wholeLine,
} from "../vdf/edit";
import { PLATFORMS } from "../vdf/merge";
import { rootBlock, sameKey } from "../vdf/model";
import { parseVdf } from "../vdf/parse";
import type { BaseView } from "./base-view";

export const ANIMATION_MANIFEST = "scripts/hudanimations_manifest.txt";
export const HITMARKER_PANEL = "TitanHitmarker";

const CHARGE_PANELS = STATE_PANELS.uberCharged;

/** Colour names or "R G B A" values for each state the layout sets. */
export interface AnimationColours {
	ammoLow?: string;
	healthBuffed?: string;
	healthLow?: string;
	uberCharged?: string;
}

export interface AnimationInput {
	colours: AnimationColours;
	hitmarker: boolean;
	/** The colour a panel shows at rest, to return to when a state ends. */
	resting: (panel: string) => string;
}

function setColour(panel: string, colour: string, duration = "0"): AnimCommand {
	return {
		args: ["Animate", panel, "FgColor", colour, "Linear", "0", duration],
	};
}

function isColourOf(command: AnimCommand, panels: readonly string[]): boolean {
	const [verb, panel, variable] = command.args;
	return (
		sameKey(verb ?? "", "animate") &&
		sameKey(variable ?? "", "fgcolor") &&
		panels.some((name) => sameKey(name, panel ?? ""))
	);
}

interface AnimationFile {
	events: AnimEvent[];
	path: string;
	splices: Splice[];
	text: string;
}

/** The animation files TF2's manifest lists, in order, with the edits to each. */
class AnimationEditor {
	readonly #files: AnimationFile[];

	constructor(base: BaseView) {
		const manifest = rootBlock(parseVdf(base.text(ANIMATION_MANIFEST)));
		this.#files = manifest.value.flatMap((pair) => {
			if (typeof pair.value !== "string" || !sameKey(pair.key, "file")) {
				return [];
			}
			const text = base.text(pair.value);
			const events = parseAnimations(text, { spans: true });
			return [{ events, path: pair.value, splices: [], text }];
		});
	}

	/** The definitions of an event the game uses: one, unless platforms differ. */
	#used(name: string): AnimEvent[] {
		const events = this.#files.map((file) => file.events);
		const found = PLATFORMS.flatMap(
			(platform) => findEvent(events, name, platform) ?? []
		);
		return [...new Set(found)];
	}

	/** TF2's event with some of its commands dropped and new ones added. */
	extend(name: string, add: AnimCommand[], drop: readonly string[] = []): void {
		const used = this.#used(name);
		for (const event of used) {
			const file = this.#files.find((entry) => entry.events.includes(event));
			if (file) {
				this.#edit(file, event, add, drop);
			}
		}
		const last = this.#files.at(-1);
		if (used.length === 0 && last) {
			const newline = newlineOf(last.text);
			const text = writeAnimations([{ commands: add, name }]);
			last.splices.push({
				end: last.text.length,
				start: last.text.length,
				text: `${newline}${text.replaceAll("\r\n", newline)}`,
			});
		}
	}

	#edit(
		{ splices, text }: AnimationFile,
		event: AnimEvent,
		add: readonly AnimCommand[],
		drop: readonly string[]
	): void {
		for (const command of event.commands) {
			if (command.at && isColourOf(command, drop)) {
				const { end, start } = command.at;
				splices.push({ ...wholeLine(text, start, end), text: "" });
			}
		}
		const close = (event.at?.end ?? 0) - 1;
		const newline = newlineOf(text);
		const end = endOfBlock(text, close);
		const added = add.map((command) => `\t${writeCommand(command)}${newline}`);
		splices.push({
			end: end?.at ?? close,
			start: end?.at ?? close,
			text: `${end ? "" : newline}${added.join("")}`,
		});
	}

	/** The files with a change, by path. */
	changed(): Map<string, string> {
		return new Map(
			this.#files
				.filter((file) => file.splices.length > 0)
				.map((file) => [file.path, applySplices(file.text, file.splices)])
		);
	}

	/** A pulse event that tints panels, and its stop event that tints them back. */
	state(
		pulse: string,
		colour: string | undefined,
		panels: readonly string[],
		resting: (panel: string) => string
	): void {
		if (!colour) {
			return;
		}
		this.extend(
			pulse,
			panels.map((panel) => setColour(panel, colour)),
			panels
		);
		this.extend(
			`${pulse}Stop`,
			panels.map((panel) => setColour(panel, resting(panel))),
			panels
		);
	}
}

/** The animation files this layout changes; empty when it changes none. */
export function editAnimations(
	base: BaseView,
	input: AnimationInput
): Map<string, string> {
	const editor = new AnimationEditor(base);
	const { colours, resting } = input;
	editor.state(
		"HudHealthBonusPulse",
		colours.healthBuffed,
		STATE_PANELS.healthBuffed,
		resting
	);
	editor.state(
		"HudHealthDyingPulse",
		colours.healthLow,
		STATE_PANELS.healthLow,
		resting
	);
	editor.state(
		"HudLowAmmoPulse",
		colours.ammoLow,
		STATE_PANELS.ammoLow,
		resting
	);
	if (colours.uberCharged) {
		editor.extend(
			"HudMedicCharged",
			CHARGE_PANELS.map((panel) =>
				setColour(panel, colours.uberCharged ?? "", "0.1")
			),
			CHARGE_PANELS
		);
		editor.extend(
			"HudMedicChargedStop",
			CHARGE_PANELS.map((panel) => setColour(panel, resting(panel))),
			CHARGE_PANELS
		);
	}
	if (input.hitmarker) {
		editor.extend("DamagedPlayer", [
			{
				args: ["Animate", HITMARKER_PANEL, "Alpha", "255", "Linear", "0", "0"],
			},
			{
				args: [
					"Animate",
					HITMARKER_PANEL,
					"Alpha",
					"0",
					"Linear",
					"0.1",
					"0.15",
				],
			},
		]);
	}
	return editor.changed();
}
