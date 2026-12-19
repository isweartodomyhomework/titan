import { describe, expect, test } from "bun:test";

import type { PoolServer } from "@hype/contracts/staff-map-pools";

import { assignText, serverState } from "./pool-server-state";

const pool = { id: "p1", revision: 4 };
const server = (patch: Partial<PoolServer>): PoolServer => ({
	address: "play.example.com:27015",
	countryId: "SG",
	enabled: true,
	flagId: "",
	id: "s1",
	name: "play.example.com:27015",
	poolId: "p1",
	readAt: null,
	readRevision: null,
	region: "SEA",
	template: null,
	...patch,
});

describe("serverState", () => {
	test("from its own file to the newest version", () => {
		expect(serverState(server({ poolId: null }), undefined).label).toBe(
			"Own rotation file"
		);
		expect(serverState(server({}), pool).label).toBe("Not read yet");
		expect(serverState(server({ readRevision: 3 }), pool).label).toBe(
			"Has version 3 of 4"
		);
		expect(serverState(server({ readRevision: 4 }), pool)).toEqual({
			label: "Up to date",
			tone: "good",
		});
	});
});

describe("assignText", () => {
	test("names only what happens", () => {
		expect(assignText(1, 0)).toStartWith("1 server starts to use this pool. A");
		expect(assignText(0, 2)).toStartWith(
			"2 servers go back to their own rotation file. A"
		);
		expect(assignText(2, 1)).toContain(
			"2 servers start to use this pool. 1 server goes back to its own"
		);
	});
});
