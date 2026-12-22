// bun test apps/server/src/services/chat/server-names.test.ts — no database.
import { describe, expect, test } from "bun:test";

import {
	globalLineServer,
	hostnamePlace,
	isServerAddress,
	serverLabel,
} from "./server-names";
import type { ChatServerName } from "./servers";

const de: ChatServerName = {
	alias: "",
	hostname: "titan.tf DE | MvM x1000",
	ip: "51.116.171.204:27015",
	place: "DE",
};
const hk: ChatServerName = {
	alias: "titan.tf HK | x1000",
	hostname: "titan.tf HK | x1000",
	ip: "x1000.titan.tf:27015",
	place: "HK",
};
const fresh: ChatServerName = {
	alias: "",
	hostname: "",
	ip: "4.157.253.62:27015",
	place: "US",
};

const names = new Map([de, hk, fresh].map((s) => [s.ip, s]));

describe("server names in Global (#1353)", () => {
	test("addresses are never names", () => {
		expect(isServerAddress("51.116.171.204:27015")).toBe(true);
		expect(isServerAddress("x1000.titan.tf:27015")).toBe(true);
		expect(isServerAddress("20.239.95.250")).toBe(true);
		expect(isServerAddress("x1000")).toBe(false);
		expect(isServerAddress("titan.tf HK | x1000")).toBe(false);
	});

	test("place code from a hostname", () => {
		expect(hostnamePlace("titan.tf HK | x1000")).toBe("HK");
		expect(hostnamePlace("Titan.TF [SG] | Payload")).toBe("SG");
		expect(hostnamePlace("titan.tf HK 2 | MvM")).toBe("HK");
		expect(hostnamePlace("titan.tf MvM | x")).toBe("");
		expect(hostnamePlace("x1000")).toBe("");
	});

	test("a line stored with its address takes the server's name", () => {
		const row = { channel: de.ip, serverName: de.ip };
		expect(globalLineServer(names, row)).toBe("[DE] MvM x1000");
	});

	test("a stored name keeps its own name and gets the place", () => {
		expect(serverLabel(hk, "titan.tf HK | x1000")).toBe("[HK] x1000");
		// A website line in a server channel stored the short name.
		expect(serverLabel(hk, "x1000")).toBe("[HK] x1000");
		expect(serverLabel(undefined, "Titan.TF SG x1000")).toBe("[SG] x1000");
		// An old address the registry no longer has: the hostname's place.
		expect(serverLabel(undefined, "titan.tf DE | x1000")).toBe("[DE] x1000");
	});

	test("unknown, empty and never-heard servers still show no address", () => {
		expect(serverLabel(hk, "Unknown")).toBe("[HK] x1000");
		expect(serverLabel(fresh, fresh.ip)).toBe("[US] Server");
		expect(serverLabel(undefined, "1.2.3.4:27015")).toBe("Server");
	});

	test("website lines in Global stay Global", () => {
		expect(
			globalLineServer(names, { channel: "global", serverName: "Global" })
		).toBe("Global");
	});
});
