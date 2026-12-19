// Pure input rules of the staff console forms (unit-tested in staff-fields.test.ts).
import { dollarsToCents } from "@hype/contracts/money";

const INTEGER = /^\d+$/;

/** A whole number typed by staff, or undefined. */
export function parseWhole(raw: string): number | undefined {
	const value = raw.trim();
	return INTEGER.test(value) ? Number(value) : undefined;
}

/** Dollars typed by staff as integer cents ("0" is free), or undefined. */
export function parseCents(raw: string): number | undefined {
	const value = raw.trim();
	if (value === "0") {
		return 0;
	}
	return dollarsToCents(value) ?? undefined;
}
