// What Fort Fortune sounds like: which Team Fortress 2 sound goes with which
// answer of the server. When one may play at all (the sound setting, a hidden
// tab, before the first click) is decided in lib/tf2-sound-player.ts.
import type {
	FortuneBuildResult,
	FortuneOutcome,
} from "@hype/contracts/fortune";
import type { FortuneReels } from "@hype/contracts/fortune-catalog";

import { playTf2Sound, warmTf2Sounds } from "@/lib/tf2-sound-player";
import type { Tf2Sound } from "@/lib/tf2-sounds";

/** Everything but the long fanfare, which loads when a map is finished. */
const OFTEN: readonly Tf2Sound[] = [
	"crate-shuffle",
	"reel-stop",
	"coins",
	"big-win",
	"bonus-spins",
	"shield",
	"raid",
	"rocket-shot",
	"explosion",
	"shield-break",
	"crate-open",
	"build",
	"upgrade",
	"repair",
];

let endShuffle: (() => void) | null = null;

export function stopShuffle() {
	endShuffle?.();
	endShuffle = null;
}

/**
 * The crate shuffle, for as long as the reels roll. With reduced motion they
 * do not roll, so there is nothing for it to go with.
 */
export function startShuffle(reduced: boolean) {
	stopShuffle();
	if (!reduced) {
		endShuffle = playTf2Sound("crate-shuffle", { loop: true });
	}
	warmTf2Sounds(OFTEN);
}

/** One reel comes to a stop; the last one ends the shuffle. */
export function playReelStop(reel: number) {
	playTf2Sound("reel-stop");
	if (reel === 2) {
		stopShuffle();
	}
}

/** The sound of a spin's line once it lights up, or null for silence. */
export function spinWinSound({
	coins,
	outcome,
	reels,
}: {
	coins: number;
	outcome: FortuneOutcome;
	reels: FortuneReels;
}): Tf2Sound | null {
	switch (outcome.kind) {
		case "coins":
			return reels.every((face) => face === reels[0]) ? "big-win" : "coins";
		case "spins":
			return "bonus-spins";
		case "shield":
			return outcome.added ? "shield" : "coins";
		case "raid":
			return coins > 0 ? "coins" : "raid";
		case "attack":
			// With a target, the rocket and what it hits are heard next.
			return coins > 0 ? "coins" : null;
		default:
			return null;
	}
}

export function playSpinWin(spin: Parameters<typeof spinWinSound>[0]) {
	const sound = spinWinSound(spin);
	if (sound) {
		playTf2Sound(sound);
	}
}

/** What a build or a repair sounds like. */
export function workSound(
	{ mapComplete, stage }: Pick<FortuneBuildResult, "mapComplete" | "stage">,
	repaired: boolean
): Tf2Sound {
	if (mapComplete) {
		return "map-finished";
	}
	if (repaired) {
		return "repair";
	}
	return stage > 1 ? "upgrade" : "build";
}
