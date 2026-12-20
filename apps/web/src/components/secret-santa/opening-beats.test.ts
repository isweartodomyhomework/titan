import { describe, expect, test } from "bun:test";

import {
	beatHold,
	itemsOut,
	nextBeat,
	type OpeningBeat,
	parcelPhaseAt,
} from "./opening-beats";

/** Every beat from the tap to the summary for a gift of `count` items. */
function walk(count: number): OpeningBeat[] {
	const beats: OpeningBeat[] = [{ kind: "ready" }];
	while (beats.at(-1)?.kind !== "summary") {
		beats.push(nextBeat(beats.at(-1) as OpeningBeat, count));
	}
	return beats;
}

describe("opening beats", () => {
	test("shake, untie, lid, each item in turn, the sender, the summary", () => {
		expect(walk(3)).toEqual([
			{ kind: "ready" },
			{ kind: "shake" },
			{ kind: "untie" },
			{ kind: "lid" },
			{ index: 0, kind: "item" },
			{ index: 1, kind: "item" },
			{ index: 2, kind: "item" },
			{ kind: "sender" },
			{ kind: "summary" },
		]);
	});

	test("a parcel with no items still reveals the sender", () => {
		expect(walk(0).map((beat) => beat.kind)).toEqual([
			"ready",
			"shake",
			"untie",
			"lid",
			"sender",
			"summary",
		]);
	});

	test("only the timed beats move on by themselves", () => {
		expect(beatHold({ kind: "ready" })).toBeNull();
		expect(beatHold({ kind: "shake" })).toBeNull();
		expect(beatHold({ kind: "summary" })).toBeNull();
		expect(beatHold({ index: 0, kind: "item" })).toBeGreaterThan(0);
	});

	test("items out and the parcel's look follow the beat", () => {
		expect(itemsOut({ kind: "lid" }, 4)).toBe(0);
		expect(itemsOut({ index: 2, kind: "item" }, 4)).toBe(2);
		expect(itemsOut({ kind: "summary" }, 4)).toBe(4);
		expect(parcelPhaseAt({ kind: "ready" })).toBe("waiting");
		expect(parcelPhaseAt({ kind: "untie" })).toBe("untie");
		expect(parcelPhaseAt({ index: 0, kind: "item" })).toBe("open");
	});
});
