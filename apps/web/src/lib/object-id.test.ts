/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { idTime } from "./object-id";

describe("idTime", () => {
	test("reads the second a database id was made", () => {
		expect(idTime("5f5e1000aaaaaaaaaaaaaaaa")).toBe(
			new Date(0x5f_5e_10_00 * 1000).toISOString()
		);
	});

	test("is null for anything that is not a database id", () => {
		expect(idTime("")).toBeNull();
		expect(idTime("123")).toBeNull();
		expect(idTime("zzzzzzzzzzzzzzzzzzzzzzzz")).toBeNull();
	});
});
