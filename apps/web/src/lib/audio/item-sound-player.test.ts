/// <reference types="bun" />

/**
 * The sound item player's maths (issue #974): where a jump lands, the time
 * after a jump, the saved preview volume and the gain it plays at, and the
 * waveform bars.
 */
import { describe, expect, test } from "bun:test";

import {
	clampTime,
	type PlayerState,
	timeAt,
	waveformPeaks,
} from "./item-sound-player";
import {
	DEFAULT_SOUND_VOLUME,
	gainOf,
	parseSoundVolume,
	saveSoundVolume,
	soundVolume,
	subscribeSoundVolume,
} from "./item-sound-volume";

describe("clampTime", () => {
	test("keeps a second inside the sound", () => {
		expect(clampTime(3.5, 10)).toBe(3.5);
		expect(clampTime(-2, 10)).toBe(0);
		expect(clampTime(14, 10)).toBe(10);
	});

	test("anything that is not a time plays from the start", () => {
		expect(clampTime(Number.NaN, 10)).toBe(0);
		expect(clampTime(3, Number.POSITIVE_INFINITY)).toBe(0);
		expect(clampTime(3, 0)).toBe(0);
	});
});

describe("timeAt", () => {
	const playing = (offset: number, startedAt: number): PlayerState => ({
		offset,
		playing: "/item-sounds/a.mp3",
		startedAt,
	});

	test("counts from the start without a jump", () => {
		expect(timeAt(12, playing(0, 10))).toBe(2);
	});

	test("counts on from where a jump landed", () => {
		// Jumped to 30 s at context time 100: 2.5 s later it is 32.5 s in.
		expect(timeAt(102.5, playing(30, 100))).toBe(32.5);
	});

	test("is 0 while nothing plays, and never before the jump", () => {
		expect(timeAt(50, { offset: 4, playing: null, startedAt: 10 })).toBe(0);
		expect(timeAt(9, playing(4, 10))).toBe(4);
	});
});

describe("parseSoundVolume", () => {
	test("reads a saved level and mute", () => {
		expect(parseSoundVolume('{"level":40,"muted":true}')).toEqual({
			level: 40,
			muted: true,
		});
	});

	test("pulls the level inside 0..100 in whole percents", () => {
		expect(parseSoundVolume('{"level":140,"muted":false}').level).toBe(100);
		expect(parseSoundVolume('{"level":-5,"muted":false}').level).toBe(0);
		expect(parseSoundVolume('{"level":33.6,"muted":false}').level).toBe(34);
	});

	test("falls back to the default for anything else", () => {
		for (const raw of [null, "", "loud", "[]", "null", "7"]) {
			expect(parseSoundVolume(raw)).toEqual(DEFAULT_SOUND_VOLUME);
		}
		expect(parseSoundVolume('{"level":"50","muted":"yes"}')).toEqual(
			DEFAULT_SOUND_VOLUME
		);
	});
});

describe("gainOf", () => {
	test("mute is silence whatever the level", () => {
		expect(gainOf({ level: 80, muted: true })).toBe(0);
	});

	test("the level is squared, full is 1", () => {
		expect(gainOf({ level: 100, muted: false })).toBe(1);
		expect(gainOf({ level: 50, muted: false })).toBe(0.25);
		expect(gainOf({ level: 0, muted: false })).toBe(0);
	});
});

describe("saveSoundVolume", () => {
	test("saves, tells subscribers and reads back the same object", () => {
		let calls = 0;
		const stop = subscribeSoundVolume(() => {
			calls += 1;
		});
		saveSoundVolume({ level: 35, muted: false });
		stop();
		expect(calls).toBe(1);
		const saved = soundVolume();
		expect(saved).toEqual({ level: 35, muted: false });
		expect(soundVolume()).toBe(saved);
		saveSoundVolume(DEFAULT_SOUND_VOLUME);
	});
});

describe("waveformPeaks", () => {
	test("scales the loudest bar to 1", () => {
		const samples = new Float32Array([0.125, 0.125, 0.5, 0.5, 0.25, 0.25]);
		expect(Array.from(waveformPeaks([samples], 3))).toEqual([0.25, 1, 0.5]);
	});

	test("an empty sound is flat", () => {
		expect(Array.from(waveformPeaks([], 4))).toEqual([0, 0, 0, 0]);
	});
});
