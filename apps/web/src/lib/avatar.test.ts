import { describe, expect, test } from "bun:test";

import { avatarAt, avatarPx, smallAvatar } from "@/lib/avatar";

describe("avatarAt", () => {
	const full = "https://avatars.steamstatic.com/abc123_full.jpg";
	test("small pictures take the 64 px file, larger ones keep the full one", () => {
		expect(avatarAt(full, 32)).toBe(
			"https://avatars.steamstatic.com/abc123_medium.jpg"
		);
		expect(avatarAt(full, 40)).toBe(full);
		expect(avatarAt(full, 128)).toBe(full);
	});

	test("still drops the default picture and empty values when large", () => {
		expect(
			avatarAt(
				"https://avatars.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb_full.jpg",
				128
			)
		).toBeUndefined();
		expect(avatarAt(null, 128)).toBeUndefined();
	});
});

describe("avatarPx", () => {
	test("reads the largest size class, else the size prop", () => {
		expect(avatarPx("default", "size-20 sm:size-24 md:size-32")).toBe(128);
		expect(avatarPx("sm", "size-4")).toBe(16);
		expect(avatarPx("lg")).toBe(40);
		expect(avatarPx("sm", "ring-1 ring-foreground/40")).toBe(24);
		expect(avatarPx()).toBe(32);
	});
});

describe("smallAvatar", () => {
	test("maps Steam full avatars to the 64 px variant", () => {
		expect(smallAvatar("https://avatars.steamstatic.com/abc123_full.jpg")).toBe(
			"https://avatars.steamstatic.com/abc123_medium.jpg"
		);
		expect(
			smallAvatar("https://avatars.akamai.steamstatic.com/ff00_full.jpg")
		).toBe("https://avatars.akamai.steamstatic.com/ff00_medium.jpg");
	});

	test("leaves other URLs alone and drops empty values", () => {
		expect(smallAvatar("/demo/avatars/01.svg")).toBe("/demo/avatars/01.svg");
		expect(smallAvatar("https://cdn.discordapp.com/a_full.jpg")).toBe(
			"https://cdn.discordapp.com/a_full.jpg"
		);
		expect(smallAvatar("")).toBeUndefined();
		expect(smallAvatar(null)).toBeUndefined();
	});

	test("drops Steam's default question mark picture", () => {
		const hash = "fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb";
		for (const suffix of ["", "_medium", "_full"]) {
			expect(
				smallAvatar(`https://avatars.steamstatic.com/${hash}${suffix}.jpg`)
			).toBeUndefined();
		}
	});
});
