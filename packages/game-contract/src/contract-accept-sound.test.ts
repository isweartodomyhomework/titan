import { describe, expect, test } from "bun:test";

import { ContractAcceptSoundSchema } from "./domains/challenges-contracts";

describe("contract accept sound (#328)", () => {
	test("takes a sound path under sound/, trimmed and lowercased", () => {
		expect(ContractAcceptSoundSchema.parse(" vo/announcer_success.mp3 ")).toBe(
			"vo/announcer_success.mp3"
		);
		expect(ContractAcceptSoundSchema.parse("UI/Quest_Alert.wav")).toBe(
			"ui/quest_alert.wav"
		);
	});

	test("rejects other files, absolute paths and parent folders", () => {
		for (const bad of [
			"",
			"vo/announcer_success.ogg",
			"/vo/announcer_success.mp3",
			"vo/../../cfg/server.wav",
			"vo/announcer success.mp3",
			`${"a/".repeat(60)}x.wav`,
		]) {
			expect(ContractAcceptSoundSchema.safeParse(bad).success).toBe(false);
		}
	});
});
