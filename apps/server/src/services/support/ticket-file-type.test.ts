// What is kept of the files sent with a ticket: decided by the bytes, never
// by the name Discord passes on.
import { describe, expect, test } from "bun:test";

import { cleanFileName, isDiscordFileUrl } from "./ticket-attachments";
import { fileTypeOf } from "./ticket-file-type";

const bytes = (...parts: (number[] | string)[]) =>
	new Uint8Array(
		parts.flatMap((part) =>
			typeof part === "string" ? [...Buffer.from(part, "latin1")] : part
		)
	);

const PNG = bytes([0x89], "PNG\r\n", [0x1a, 0x0a], "\0\0\0\rIHDR");

describe("fileTypeOf", () => {
	test("pictures and videos by their signature", () => {
		expect(fileTypeOf(PNG, "shot.png")?.contentType).toBe("image/png");
		expect(
			fileTypeOf(bytes([0, 0, 0, 24], "ftypisom"), "clip.mp4")?.contentType
		).toBe("video/mp4");
		expect(
			fileTypeOf(bytes([0, 0, 0, 24], "ftypqt  "), "clip.mov")?.contentType
		).toBe("video/quicktime");
		expect(
			fileTypeOf(
				bytes([0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x82, 0x84], "webm"),
				"clip.webm"
			)?.contentType
		).toBe("video/webm");
	});

	test("the name never makes a file something it is not", () => {
		const exe = bytes("MZ", [0x90, 0, 3, 0]);
		for (const name of ["setup.exe", "shot.png", "log.txt"]) {
			expect(fileTypeOf(exe, name)).toBeNull();
		}
		// A picture that is named as a program is stored as a picture.
		expect(fileTypeOf(PNG, "shot.exe")?.extension).toBe("png");
		expect(fileTypeOf(bytes("PK", [3, 4]), "maps.zip")).toBeNull();
		expect(fileTypeOf(bytes("<script>"), "page.html")).toBeNull();
		expect(fileTypeOf(bytes("#!/bin/sh\n"), "run.sh")).toBeNull();
		expect(fileTypeOf(bytes(), "log.txt")).toBeNull();
		// AVIF and HEIC share MP4's container.
		expect(fileTypeOf(bytes([0, 0, 0, 24], "ftypavif"), "a.mp4")).toBeNull();
	});

	test("logs and configs are kept as plain text", () => {
		expect(fileTypeOf(bytes("line one\r\nline\ttwo"), "console.log")).toEqual({
			contentType: "text/plain; charset=utf-8",
			extension: "txt",
		});
		expect(fileTypeOf(bytes([0xff, 0xfe, 0x41]), "utf16.txt")).toBeNull();
	});
});

test("file names are safe for a header and carry the real extension", () => {
	const png = { contentType: "image/png", extension: "png" };
	expect(cleanFileName("my shot (1).jpg", png)).toBe("my-shot-1.png");
	expect(cleanFileName('../../"x"\r\n.exe', png)).toBe("x.png");
	expect(cleanFileName("日本.png", png)).toBe("file.png");
});

test("only Discord's own file hosts are fetched", () => {
	expect(
		isDiscordFileUrl(
			"https://cdn.discordapp.com/ephemeral-attachments/1/2/a.png?ex=1"
		)
	).toBe(true);
	for (const url of [
		"http://cdn.discordapp.com/a.png",
		"https://cdn.discordapp.com:8443/a.png",
		"https://cdn.discordapp.com.example.org/a.png",
		"https://example.org/cdn.discordapp.com",
		"file:///etc/passwd",
		"nonsense",
	]) {
		expect(isDiscordFileUrl(url)).toBe(false);
	}
});
