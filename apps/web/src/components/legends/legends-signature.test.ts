/// <reference types="bun" />
// A legend's signature skill on the update page: picked by the power key,
// worded as the game plugin words it.
import { describe, expect, test } from "bun:test";
import { LEGEND_SIGNATURES } from "@hype/contracts/legends-hunt";

import { SEVEN } from "./legends-seven-data";
import {
	signatureOf,
	signatureTiming,
	signatureWarning,
} from "./legends-signature";

describe("signatureOf", () => {
	test("a power key gives its skill", () => {
		expect(signatureOf("kritzkrieg")?.name).toBe("Nuclear Option");
		expect(signatureOf("cloak")?.name).toBe("Backstab Tour");
		expect(signatureOf("larper")?.name).toBe("Banner Barrage");
	});

	test("The Larper's old key, no power and nothing give none", () => {
		expect(signatureOf("barrage")).toBeNull();
		expect(signatureOf("none")).toBeNull();
		expect(signatureOf(null)).toBeNull();
		expect(signatureOf(undefined)).toBeNull();
	});

	test("every legend has one, and a mimic keeps Purple Inferno", () => {
		const names = SEVEN.map((l) => signatureOf(l.powerKey)?.name ?? null);
		expect(names).toEqual([
			"Nuclear Option",
			"Wall of Text",
			"Banner Barrage",
			"Purple Inferno",
			"Hunter's Mark",
			"Thread Lock",
			"Backstab Tour",
		]);
	});
});

describe("signatureWarning", () => {
	test("reads like the game's chat and center text", () => {
		const nuke = signatureOf("kritzkrieg");
		expect(nuke && signatureWarning(nuke, "I", "Ada")).toBe(
			"Legend I · Ada is calling in a NUKE! Get away from the marked spot!"
		);
	});
});

describe("signatureTiming", () => {
	test("says the wind-up, the cap per spawn and the cooldown", () => {
		const nuke = signatureOf("kritzkrieg");
		const lock = signatureOf("revengeCrits");
		expect(nuke && signatureTiming(nuke)).toBe(
			"Starts 3 s after the warning. Up to 3 casts per spawn, at least 50 s apart."
		);
		expect(lock && signatureTiming(lock)).toBe(
			"Starts 2.5 s after the warning. Up to 5 casts per spawn, at least 30 s apart."
		);
	});

	test("one cast is one cast, and no line has an em dash", () => {
		const once = {
			cooldownSeconds: 25,
			name: "Once",
			perFight: 1,
			text: "Hits once.",
			warning: "is about to hit!",
			windupSeconds: 2,
		};
		expect(signatureTiming(once)).toContain("Up to 1 cast per spawn");
		for (const signature of Object.values(LEGEND_SIGNATURES)) {
			if (signature) {
				expect(signatureTiming(signature)).not.toContain("\u2014");
				expect(signatureWarning(signature, "I", "A")).not.toContain("\u2014");
			}
		}
	});
});
