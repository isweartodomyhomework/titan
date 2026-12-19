// What a merchant remembers about this browser: the day he last said hello,
// whether his easter egg was found and is on, and the contracts he already
// told about. In localStorage, so it outlives a page change; a browser that
// keeps nothing (private mode) gets a merchant who forgets.

import type { MerchantId } from "@hype/contracts/merchants";

export interface MerchantMemory {
	/** His easter egg look is on. */
	egg: boolean;
	/** The viewer found the easter egg at least once. */
	found: boolean;
	/** The UTC day ("2026-12-19") he last greeted the viewer. */
	greetedDay: string;
	/** News he already gave (contract ids), newest last. */
	seen: string[];
}

type Stored = Partial<Record<keyof MerchantMemory, unknown>>;

const KEY = "titan-merchant";
const SEEN_MAX = 200;

export const FORGETFUL: MerchantMemory = {
	egg: false,
	found: false,
	greetedDay: "",
	seen: [],
};

/** The UTC day of `ms`, as merchants count days. */
export const utcDay = (ms: number): string =>
	new Date(ms).toISOString().slice(0, 10);

export function readMemory(id: MerchantId): MerchantMemory {
	try {
		const raw = localStorage.getItem(`${KEY}:${id}`);
		if (!raw) {
			return FORGETFUL;
		}
		const value = JSON.parse(raw) as Stored;
		return {
			egg: value.egg === true,
			found: value.found === true,
			greetedDay: typeof value.greetedDay === "string" ? value.greetedDay : "",
			seen: Array.isArray(value.seen)
				? value.seen
						.filter((entry): entry is string => typeof entry === "string")
						.slice(-SEEN_MAX)
				: [],
		};
	} catch {
		return FORGETFUL;
	}
}

export function writeMemory(id: MerchantId, memory: MerchantMemory): void {
	try {
		localStorage.setItem(
			`${KEY}:${id}`,
			JSON.stringify({ ...memory, seen: memory.seen.slice(-SEEN_MAX) })
		);
	} catch {
		// Storage full or off: he forgets, nothing breaks.
	}
}
