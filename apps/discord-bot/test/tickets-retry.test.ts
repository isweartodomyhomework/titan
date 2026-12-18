// A ticket sent from /bug or /ticket is tried again after a timeout or a busy
// backend, always with the same Idempotency-Key, so the backend opens it once
// (#804). The backend side is in apps/server chat-tickets.test.ts.
import { describe, expect, test } from "bun:test";
import { BackendError, httpBackend } from "../src/backend";
import type { Call } from "../src/backend-game";
import { TICKET_RETRY_MS, ticketBackend } from "../src/tickets/backend";

const INPUT = { files: [], kind: "bug" as const, message: "It broke" };
const OPENED = {
	skipped: [],
	status: "opened" as const,
	ticket: { number: 7, url: "https://hype.example.com/tickets/7" },
};

/** A Call that fails as told, then answers; it records every try. */
function fakeCall(failures: unknown[]) {
	const tries: { about: Parameters<Call>[3]; path: string }[] = [];
	const call = ((_method, path, schema, about) => {
		tries.push({ about, path });
		const failure = failures.shift();
		if (failure !== undefined) {
			return Promise.reject(failure);
		}
		return Promise.resolve(schema.parse(OPENED));
	}) as Call;
	return { call, tries };
}

const noWait = () => Promise.resolve();
const UUID = /^[0-9a-f-]{36}$/;

describe("opening a ticket", () => {
	test("a timeout and a busy backend are tried again with the same key", async () => {
		const waits: number[] = [];
		const { call, tries } = fakeCall([
			new BackendError("backend timed out"),
			new BackendError("backend answered 409", 409),
		]);
		const backend = ticketBackend(call, (ms) => {
			waits.push(ms);
			return Promise.resolve();
		});
		expect(await backend.openTicket("123", INPUT)).toEqual(OPENED);
		expect(tries).toHaveLength(3);
		const keys = new Set(tries.map((t) => t.about?.idempotencyKey));
		expect(keys.size).toBe(1);
		expect([...keys][0]).toMatch(UUID);
		expect(tries.every((t) => t.about?.discordId === "123")).toBe(true);
		expect(waits).toEqual([...TICKET_RETRY_MS]);
	});

	test("each new ticket gets its own key", async () => {
		const { call, tries } = fakeCall([]);
		const backend = ticketBackend(call, noWait);
		await backend.openTicket("123", INPUT);
		await backend.openTicket("123", INPUT);
		expect(tries[0]?.about?.idempotencyKey).not.toBe(
			tries[1]?.about?.idempotencyKey
		);
	});

	test("gives up after three tries, and never retries a refusal", async () => {
		const down = () => new BackendError("backend answered 503", 503);
		const busy = fakeCall([down(), down(), down(), down()]);
		await expect(
			ticketBackend(busy.call, noWait).openTicket("123", INPUT)
		).rejects.toThrow("503");
		expect(busy.tries).toHaveLength(3);

		const refused = fakeCall([new BackendError("backend answered 400", 400)]);
		await expect(
			ticketBackend(refused.call, noWait).openTicket("123", INPUT)
		).rejects.toThrow("400");
		expect(refused.tries).toHaveLength(1);
	});

	test("the key travels as the Idempotency-Key header", async () => {
		const seen: Record<string, string>[] = [];
		const backend = httpBackend({
			baseUrl: "https://api.hype.example.com",
			fetch: ((_url: string, init: RequestInit) => {
				seen.push(init.headers as Record<string, string>);
				return Promise.resolve(Response.json(OPENED));
			}) as unknown as typeof fetch,
			timeoutMs: 2500,
			token: "t".repeat(40),
		});
		await backend.openTicket("123", INPUT);
		expect(seen[0]?.["Idempotency-Key"]).toMatch(UUID);
		// Other calls carry no key.
		await backend.player("someone").catch(() => undefined);
		expect(seen[1]?.["Idempotency-Key"]).toBeUndefined();
	});
});
