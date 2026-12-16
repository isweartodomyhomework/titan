// The free-text "Game modes" field of a contract task against the modes the
// game servers know: which objectives they can count there.
import {
	type GameMode,
	gameModeByName,
	gameModeTracks,
} from "@hype/contracts/game-modes";

/** The modes a field like "Dodgeball, *mvm*" names; "x!NOT" excludes one, so it names none. */
export function taskModes(text: string): {
	modes: GameMode[];
	unknown: string[];
} {
	const modes: GameMode[] = [];
	const unknown: string[] = [];
	for (const name of text.split(",").map((part) => part.trim())) {
		if (name === "" || name.includes("!NOT")) {
			continue;
		}
		const mode = gameModeByName(name);
		if (mode) {
			modes.push(mode);
		} else {
			unknown.push(name);
		}
	}
	return { modes, unknown };
}

/** Can a server of one of these game modes count `code`? No or unknown modes: yes. */
export function isTrackable(text: string, code: string): boolean {
	const { modes, unknown } = taskModes(text);
	return (
		modes.length === 0 ||
		unknown.length > 0 ||
		modes.some((mode) => gameModeTracks(mode, code))
	);
}
