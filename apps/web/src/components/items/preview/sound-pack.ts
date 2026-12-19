// The "Sound pack" note of a sound item's inspect window (#315): items whose
// lines differ per class, or that pick one of several lines at random, say so
// and how many sounds they hold. Read from the same voice table the game plays
// (lib/item-sound-packs.ts, kept in step with titan-effects/voice.sp).
import { itemSound } from "@/lib/item-sounds";

/** TF2's classes in the order of the class menu (voicePack's group order). */
const CLASSES = [
	"Scout",
	"Soldier",
	"Pyro",
	"Demoman",
	"Heavy",
	"Engineer",
	"Medic",
	"Sniper",
	"Spy",
] as const;

/** A pack's group label when every class plays the same lines. */
const ANY_CLASS = "Lines";

export interface SoundPackSummary {
	/** One plain line on who hears what. */
	detail: string;
	/** Every file the pack can play. */
	sounds: number;
}

/** "A", "A and B", "A, B and C". */
const list = (names: readonly string[]): string =>
	names.length < 2
		? (names[0] ?? "")
		: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * What the note says for an item, or null when the item plays one sound (or
 * none): only voice packs with more than one sound are packs.
 */
export function soundPackSummary(
	type: string | null | undefined,
	fn: string | null | undefined
): SoundPackSummary | null {
	const groups = itemSound(type, fn)?.clips;
	if (!groups) {
		return null;
	}
	const sounds = groups.reduce((sum, group) => sum + group.urls.length, 0);
	if (sounds < 2) {
		return null;
	}
	const classes = groups
		.map((group) => group.label)
		.filter((label) => label !== ANY_CLASS);
	if (classes.length === 0) {
		return { detail: "Plays one of them at random each time.", sounds };
	}
	const missing = CLASSES.filter((name) => !classes.includes(name));
	let who = `Plays only as ${list(classes)}`;
	if (missing.length === 0) {
		who = "A different sound for each class";
	} else if (missing.length <= 4) {
		who = `A different sound for each class except ${list(missing)}`;
	}
	const several = groups.some(
		(group) => group.label !== ANY_CLASS && group.urls.length > 1
	);
	return {
		detail: several
			? `${who}, picked at random when a class has several.`
			: `${who}.`,
		sounds,
	};
}
