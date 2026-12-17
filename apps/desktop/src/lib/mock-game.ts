// Where TF2 is, for the browser mock. Scenarios:
// - `no-tf2`: not found on a Linux PC;
// - `mac-no-tf2`: a Mac without any Wine bottle;
// - `mac-bottles`: a Mac with TF2 in a CrossOver and in a Whisky bottle;
// - `playing`: TF2 runs already (PLAY starts it in any scenario);
// - `stop-refused`: TF2 runs as administrator, so Stop can't close it;
// - `no-stop`: the system has no Stop (Linux).

import type { GameCommands } from "./game-run";
import type { GameStatus } from "./types";

/** How long the mock's TF2 takes to open and to close. */
const GAME_MS = 900;

/** PLAY, Stop and what Steam notes in between. */
export function createGameMock(scenarios: ReadonlySet<string>) {
	let running = scenarios.has("playing") || scenarios.has("stop-refused");
	const later = (next: boolean) => {
		setTimeout(() => {
			running = next;
		}, GAME_MS);
		return null;
	};
	return {
		launch_tf2: () => later(true),
		stop_tf2: () => {
			if (scenarios.has("stop-refused")) {
				throw Object.assign(
					new Error(
						"TF2 runs as administrator, so Windows doesn't let the launcher close it. Close it in the game."
					),
					{ code: "INVALID" }
				);
			}
			return later(false);
		},
		tf2_state: () => ({ canStop: !scenarios.has("no-stop"), running }),
	} satisfies {
		[K in keyof GameCommands]: () => GameCommands[K]["result"];
	};
}

const LINUX_STEAM = "/home/player/.local/share/Steam";
const BOTTLES = "/Users/player/Library/Application Support/CrossOver/Bottles";
const WHISKY = "/Users/player/Library/Containers/com.isaacmarovitz.Whisky";
const STEAM = "drive_c/Program Files (x86)/Steam";
const TF2 = "steamapps/common/Team Fortress 2";

export const hasTf2 = (scenarios: ReadonlySet<string>) =>
	!(scenarios.has("no-tf2") || scenarios.has("mac-no-tf2"));

/** The Steam folders with TF2 in them, and the bottle each is in. */
function finds(scenarios: ReadonlySet<string>, mac: boolean) {
	if (!hasTf2(scenarios)) {
		return [];
	}
	if (!mac) {
		return [{ bottle: null, steam: LINUX_STEAM }];
	}
	return [
		{ bottle: "CrossOver bottle “Steam”", steam: `${BOTTLES}/Steam/${STEAM}` },
		{
			bottle: "Whisky bottle “Games”",
			steam: `${WHISKY}/Bottles/5E1C/${STEAM}`,
		},
	];
}

export function mockGame(
	scenarios: ReadonlySet<string>,
	manual: string | null,
	notFound: string
): GameStatus {
	const mac = [...scenarios].some((name) => name.startsWith("mac-"));
	const found = finds(scenarios, mac);
	const candidates = found.map(({ bottle, steam }) => ({
		bottle,
		path: `${steam}/${TF2}`,
	}));
	const used = candidates.find((c) => c.path === manual) ?? candidates[0];
	return {
		bottle: used?.bottle ?? null,
		candidates,
		error: used ? null : notFound,
		install: used
			? {
					customDir: `${used.path}/tf/custom`,
					gameDir: used.path,
					patchVersion: "9530000",
					source: manual ? "manual" : "auto",
					tfDir: `${used.path}/tf`,
				}
			: null,
		libraries: found.map(({ steam }) => ({ hasTf2: true, path: steam })),
		pickFrom: mac && used ? BOTTLES : null,
		platform: mac ? "macos" : "linux",
		steamRoots: found.map(({ steam }) => steam),
	};
}
