import { describe, expect, test } from "bun:test";

import { createSingleFlight, mutationFlightKey } from "./single-flight";

const sleep = (ms: number) =>
	new Promise<void>((resolve) => {
		setTimeout(resolve, ms);
	});

const deferred = <T>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, reject, resolve };
};

describe("mutationFlightKey", () => {
	test("same write, same key; reads, uploads and other bodies differ", () => {
		const a = mutationFlightKey("post", "/api/shop/buy", { id: "x", qty: 1 });
		expect(a).toBe(
			mutationFlightKey("POST", "/api/shop/buy", { id: "x", qty: 1 })
		);
		expect(a).not.toBe(
			mutationFlightKey("POST", "/api/shop/buy", { id: "x", qty: 2 })
		);
		expect(a).not.toBe(
			mutationFlightKey("PUT", "/api/shop/buy", { id: "x", qty: 1 })
		);
		expect(mutationFlightKey("GET", "/api/shop", undefined)).toBeNull();
		expect(mutationFlightKey("POST", "/up", new FormData())).toBeNull();
		expect(mutationFlightKey("POST", "/up", new Blob(["x"]))).toBeNull();
		// Two explicit keys are two intents; the same one is one.
		const k1 = "11111111-1111-4111-8111-111111111111";
		const k2 = "22222222-2222-4222-8222-222222222222";
		expect(mutationFlightKey("POST", "/a", {}, k1)).not.toBe(
			mutationFlightKey("POST", "/a", {}, k2)
		);
		expect(mutationFlightKey("POST", "/a", {}, k1)).toBe(
			mutationFlightKey("POST", "/a", {}, k1)
		);
	});
});

describe("createSingleFlight", () => {
	test("a double submit sends one request and both callers get its result", async () => {
		const flight = createSingleFlight();
		const gate = deferred<{ ok: true }>();
		let sent = 0;
		const send = () => {
			sent += 1;
			return gate.promise;
		};
		const key = mutationFlightKey("POST", "/api/shop/buy", { id: "x" });
		const first = flight(key, send);
		const second = flight(key, send);
		expect(flight.size()).toBe(1);
		gate.resolve({ ok: true });
		expect(await Promise.all([first, second])).toEqual([
			{ ok: true },
			{ ok: true },
		]);
		expect(sent).toBe(1);
		expect(flight.size()).toBe(0);
	});

	test("ten parallel identical writes apply once", async () => {
		const flight = createSingleFlight();
		let sent = 0;
		const key = mutationFlightKey("POST", "/api/gems/buy", { pack: "p1" });
		await Promise.all(
			Array.from({ length: 10 }, () =>
				flight(key, async () => {
					sent += 1;
					await sleep(5);
					return sent;
				})
			)
		);
		expect(sent).toBe(1);
	});

	test("a failure reaches every caller and frees the key for a retry", async () => {
		const flight = createSingleFlight();
		const key = "POST /x  {}";
		const gate = deferred<number>();
		const a = flight(key, () => gate.promise);
		const b = flight(key, () => gate.promise);
		gate.reject(new Error("402"));
		await expect(a).rejects.toThrow("402");
		await expect(b).rejects.toThrow("402");
		expect(flight.size()).toBe(0);
		expect(await flight(key, () => Promise.resolve(7))).toBe(7);
	});

	test("the same write after the first settles goes out again", async () => {
		const flight = createSingleFlight();
		let sent = 0;
		const send = () => {
			sent += 1;
			return Promise.resolve(sent);
		};
		await flight("k", send);
		await flight("k", send);
		expect(sent).toBe(2);
	});

	test("null keys never share", async () => {
		const flight = createSingleFlight();
		let sent = 0;
		const send = async () => {
			sent += 1;
			await sleep(1);
		};
		await Promise.all([flight(null, send), flight(null, send)]);
		expect(sent).toBe(2);
	});

	test("a start that throws synchronously rejects and frees the key", async () => {
		const flight = createSingleFlight();
		await expect(
			flight("k", () => {
				throw new Error("sync");
			})
		).rejects.toThrow("sync");
		expect(flight.size()).toBe(0);
	});
});
