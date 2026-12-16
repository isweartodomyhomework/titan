import { describe, expect, test } from "bun:test";

import { bannerImage } from "./challenges";

describe("bannerImage", () => {
	test("keeps https and site paths", () => {
		expect(
			bannerImage("https://titan.tf/assets/images/challenges/orange.jpg")
		).toBe("https://titan.tf/assets/images/challenges/orange.jpg");
		expect(bannerImage("/assets/images/server.jpg")).toBe(
			"/assets/images/server.jpg"
		);
	});

	test("serves legacy relative banners from the site", () => {
		expect(bannerImage("assets/images/challenges/aot.jpg")).toBe(
			"/assets/images/challenges/aot.jpg"
		);
	});

	test("asks for http banners over https", () => {
		expect(bannerImage("http://i.imgur.com/txGiV.jpg")).toBe(
			"https://i.imgur.com/txGiV.jpg"
		);
		expect(bannerImage("//i.imgur.com/txGiV.jpg")).toBe(
			"https://i.imgur.com/txGiV.jpg"
		);
	});

	test("no image for the drawn banners and odd values", () => {
		expect(bannerImage("")).toBeNull();
		expect(bannerImage("animated_rainbow")).toBeNull();
		expect(bannerImage("javascript:alert(1)")).toBeNull();
		expect(bannerImage("not a url")).toBeNull();
	});
});
