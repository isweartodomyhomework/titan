import { describe, expect, test } from "bun:test";
import { linkErrorMessage } from "./link-errors";

describe("linkErrorMessage (#786)", () => {
	test("explains an expired or cross-browser link", () => {
		expect(linkErrorMessage("state_mismatch")).toContain("same browser");
	});

	test("keeps the existing already-linked text", () => {
		expect(linkErrorMessage("account_already_linked_to_different_user")).toBe(
			"That account is already linked to another titan.tf player."
		);
	});

	test("shows unknown codes so a screenshot names the reason", () => {
		expect(linkErrorMessage("internal_server_error")).toBe(
			"Linking didn't finish (internal_server_error). Please try again."
		);
	});

	test("never echoes markup or inherited keys", () => {
		expect(linkErrorMessage("<b>x</b>")).toBe(
			"Linking didn't finish (bxb). Please try again."
		);
		expect(linkErrorMessage("toString")).toContain("(toString)");
		expect(linkErrorMessage("")).toContain("(unknown)");
	});
});
