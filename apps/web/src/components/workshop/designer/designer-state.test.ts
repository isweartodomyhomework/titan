// The designer's state for the eight text kinds: the colour reads in game
// chat and is kept apart from a tag's or a dye's own colour, the line is
// checked with the game's rules, and the function is the game's format.
import { describe, expect, test } from "bun:test";

import { designerKind } from "@hype/contracts/workshop-designer";

import {
	type DesignState,
	designInput,
	designProblem,
	functionPreview,
	INITIAL_DESIGN,
	previewValues,
} from "./designer-state";

const textState = (patch: Partial<DesignState>): DesignState => ({
	...INITIAL_DESIGN,
	itemName: "Test",
	...patch,
});

describe("text kinds in the designer", () => {
	test("the text colour is the game's, apart from a tag's free colour", () => {
		const state = textState({
			color: "123456",
			kindId: "dead-tag",
			textColor: "8a45ee",
		});
		const kind = designerKind("dead-tag");
		expect(kind.label).toBe("*DEAD* Tag");
		expect(previewValues(state, kind).color).toBe("8a45ee");
		expect(functionPreview(state, kind)).toBe("#8A45EE|RIP");
		expect(designInput(state, null)).toEqual({
			color: "8a45ee",
			kind: "dead-tag",
			tagText: "RIP",
		});
		expect(designProblem(state, kind, false)).toBeNull();
		// A tag keeps its own colour.
		const tag = { ...state, kindId: "chat-dye" as const };
		expect(functionPreview(tag, designerKind("chat-dye"))).toBe("123456");
	});

	test("any colour of the full picker, but not one too dark to read", () => {
		const state = textState({ kindId: "hud-title", textColor: "ffcc00" });
		state.texts = { ...state.texts, "hud-title": "Rocket Jumper" };
		expect(designProblem(state, designerKind("hud-title"), false)).toBeNull();
		state.textColor = "123456";
		expect(designProblem(state, designerKind("hud-title"), false)).toBe(
			"Pick a brighter colour: this one is too dark to read in game chat."
		);
	});

	test("the line is checked with the game's rules", () => {
		const problem = (kindId: DesignState["kindId"], line: string) =>
			designProblem(
				textState({ kindId, texts: { [kindId]: line } }),
				designerKind(kindId),
				false
			);
		expect(problem("join-message", "  {name} is here  ")).toBeNull();
		expect(problem("join-message", "someone is here")).toBe(
			"Put {name} where your name goes."
		);
		expect(problem("leave-message", "{name} left {team}")).toBe(
			"{team} works only in a Join Team Message."
		);
		expect(problem("prefix-divider", "◆")).toContain("Use only these symbols:");
		expect(problem("hud-title", "Admin")).toBe(
			"This text reads like staff, the server or an advert. Choose other words."
		);
		expect(problem("spectator-tag", "")).toBe("Write some text first.");
	});
});
