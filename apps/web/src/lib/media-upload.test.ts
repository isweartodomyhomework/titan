/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { RequestTimeoutError } from "@hype/contracts/http-client";
import { MEDIA_UPLOAD_LIMITS } from "@hype/contracts/media-uploads";

import { ApiError } from "@/lib/api-client";
import {
	PictureError,
	pictureProblem,
	picturesOf,
	uploadErrorText,
} from "@/lib/media-upload";

const file = (type: string, name = "a") => new File(["x"], name, { type });
const transfer = (files: File[], text = "") => ({
	files,
	getData: (type: string) => (type === "text/plain" ? text : ""),
});

describe("the pictures of a paste or a drop", () => {
	test("picture files only, in their order", () => {
		const png = file("image/png", "1.png");
		const gif = file("image/gif", "2.gif");
		const found = picturesOf(transfer([png, file("application/zip"), gif]));
		expect(found.map(({ name }) => name)).toEqual(["1.png", "2.gif"]);
	});

	test("copied cells are text, though a picture comes with them", () => {
		expect(picturesOf(transfer([file("image/png")], "a\tb"))).toEqual([]);
		expect(picturesOf(transfer([file("image/png")], " \n"))).toHaveLength(1);
	});

	test("nothing was carried", () => {
		expect(picturesOf(null)).toEqual([]);
		expect(picturesOf(transfer([]))).toEqual([]);
	});
});

describe("a file that cannot be sent", () => {
	test("the four types pass; one the browser does not know is sent", () => {
		for (const type of ["image/png", "image/jpeg", "image/webp", "image/gif"]) {
			expect(pictureProblem({ size: 10, type })).toBeNull();
		}
		expect(pictureProblem({ size: 10, type: "" })).toBeNull();
	});

	test("another kind of file and an empty one are refused", () => {
		for (const type of ["image/svg+xml", "application/zip", "video/mp4"]) {
			expect(pictureProblem({ size: 10, type })).toContain(
				"PNG, JPG, WebP or GIF"
			);
		}
		expect(pictureProblem({ size: 0, type: "image/png" })).toContain("empty");
	});

	test("a large photo and a HEIC one are not: they are made to fit", () => {
		const { stillBytes } = MEDIA_UPLOAD_LIMITS;
		for (const type of ["image/jpeg", "image/heic"]) {
			expect(pictureProblem({ size: stillBytes * 3, type })).toBeNull();
		}
	});
});

describe("why an upload failed", () => {
	test("the server's own reason", () => {
		expect(uploadErrorText(new ApiError(429, "ANY_CAP", "Try later."))).toBe(
			"Try later."
		);
	});

	test("a proxy's answer is not shown", () => {
		expect(uploadErrorText(new ApiError(502, "HTTP_502", "Bad Gateway"))).toBe(
			"The picture could not be uploaded. Try again."
		);
	});

	test("signed out, too slow, refused before sending, offline", () => {
		expect(
			uploadErrorText(new ApiError(401, "UNAUTHORIZED", "Not signed in"))
		).toBe("Sign in to upload a picture.");
		expect(uploadErrorText(new RequestTimeoutError(1000))).toContain(
			"took too long"
		);
		expect(uploadErrorText(new PictureError("This file is empty."))).toBe(
			"This file is empty."
		);
		expect(uploadErrorText(new TypeError("Failed to fetch"))).toBe(
			"The picture could not be uploaded. Try again."
		);
	});
});
