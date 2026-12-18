import { afterEach, describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";

import { chatBridge, deleteChat, retryChat, sendChat } from "./chat-send";
import { failedMessages, failedSnapshot } from "./chat-store";
import { latestOnly, launcherWrites } from "./write-guard";

// #804: the launcher's own writes apply once when the player double clicks,
// presses Retry while a send is still out, or two saves overlap.

/** A promise with its resolve and reject, to hold a fake request open. */
function gate<T = void>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, reject, resolve };
}

interface Call {
	args: Record<string, unknown>;
	command: string;
}
const realCall = chatBridge.call;

/** Swaps the Rust bridge for one that records calls and waits for `answer`. */
function fakeBridge(answer: () => Promise<unknown>) {
	const calls: Call[] = [];
	chatBridge.call = ((command: string, args: Record<string, unknown>) => {
		calls.push({ args, command });
		return answer();
	}) as typeof chatBridge.call;
	return calls;
}

afterEach(() => {
	chatBridge.call = realCall;
	failedMessages.clear();
});

const sent = {
	emotes: {},
	item: { id: "m1" },
} as unknown as Awaited<ReturnType<typeof sendChat>>;

describe("launcherWrites", () => {
	test("the same write twice at once goes out once, and both get its answer", async () => {
		const open = gate<string>();
		let starts = 0;
		const start = () => {
			starts += 1;
			return open.promise;
		};
		const a = launcherWrites("x", start);
		const b = launcherWrites("x", start);
		open.resolve("done");
		expect(await Promise.all([a, b])).toEqual(["done", "done"]);
		expect(starts).toBe(1);
		expect(launcherWrites.size()).toBe(0);
	});

	test("after it settles the same write is a new action", async () => {
		let starts = 0;
		const start = () => {
			starts += 1;
			return Promise.resolve(starts);
		};
		expect(await launcherWrites("y", start)).toBe(1);
		expect(await launcherWrites("y", start)).toBe(2);
	});

	test("a failed write fails both callers once and frees the key", async () => {
		const open = gate();
		let starts = 0;
		const start = () => {
			starts += 1;
			return open.promise;
		};
		const a = launcherWrites("z", start);
		const b = launcherWrites("z", start);
		open.reject(new Error("offline"));
		await expect(a).rejects.toThrow("offline");
		await expect(b).rejects.toThrow("offline");
		expect(starts).toBe(1);
		expect(launcherWrites.size()).toBe(0);
	});
});

describe("chat writes", () => {
	const client = new QueryClient();
	const line = { key: "0b2f4c7e-1d3a-4e5f-9a8b-7c6d5e4f3a2b", message: "gg" };

	test("Retry pressed twice while the first try is out posts the line once", async () => {
		const open = gate<unknown>();
		const calls = fakeBridge(() => open.promise);
		const first = retryChat("global", line, client);
		const second = retryChat("global", line, client);
		open.resolve(sent);
		await Promise.all([first, second]);
		expect(calls).toHaveLength(1);
		expect(calls[0]).toEqual({
			args: { channel: "global", key: line.key, message: "gg" },
			command: "chat_send",
		});
	});

	test("a Retry while the first send is still out joins it, with the same key", async () => {
		const open = gate<unknown>();
		const calls = fakeBridge(() => open.promise);
		const first = sendChat("global", line, client);
		const retry = retryChat("global", line, client);
		open.resolve(sent);
		await Promise.all([first, retry]);
		expect(calls).toHaveLength(1);
	});

	test("a retry after a failed send reuses the line's key", async () => {
		let tries = 0;
		const calls = fakeBridge(() => {
			tries += 1;
			return tries === 1
				? Promise.reject(new Error("timed out"))
				: Promise.resolve(sent);
		});
		await expect(sendChat("global", line, client)).rejects.toThrow("timed out");
		expect(failedSnapshot().global?.map((m) => m.key)).toEqual([line.key]);
		await retryChat("global", line, client);
		expect(calls.map((c) => c.args.key)).toEqual([line.key, line.key]);
		expect(failedSnapshot().global ?? []).toEqual([]);
	});

	test("five parallel deletes of one message send one request", async () => {
		const open = gate<unknown>();
		const calls = fakeBridge(() => open.promise);
		const all = Array.from({ length: 5 }, () => deleteChat("m1"));
		open.resolve({ ok: true });
		expect(await Promise.all(all)).toEqual(
			Array.from({ length: 5 }, () => ({ ok: true }))
		);
		expect(calls).toEqual([{ args: { id: "m1" }, command: "chat_delete" }]);
	});

	test("deletes of different messages each go out", async () => {
		const calls = fakeBridge(() => Promise.resolve({ ok: true }));
		await Promise.all([deleteChat("m1"), deleteChat("m2")]);
		expect(calls.map((c) => c.args.id)).toEqual(["m1", "m2"]);
	});
});

describe("latestOnly", () => {
	test("overlapping saves never run at once and the newest is sent last", async () => {
		const finish: (() => void)[] = [];
		const sentValues: number[] = [];
		let running = 0;
		let most = 0;
		const save = latestOnly(async (value: number) => {
			running += 1;
			most = Math.max(most, running);
			sentValues.push(value);
			const open = gate();
			finish.push(() => open.resolve());
			await open.promise;
			running -= 1;
		});
		const first = save(1);
		save(2);
		save(3);
		const last = save(4);
		// 1 is out; 2 and 3 were overtaken by 4 before they could go.
		finish[0]?.();
		await new Promise((r) => setTimeout(r, 0));
		finish[1]?.();
		await Promise.all([first, last]);
		expect(sentValues).toEqual([1, 4]);
		expect(most).toBe(1);
	});

	test("a save that throws doesn't stop the newer one behind it", async () => {
		const sentValues: string[] = [];
		const save = latestOnly(async (value: string) => {
			sentValues.push(value);
			if (value === "a") {
				await Promise.resolve();
				throw new Error("offline");
			}
		});
		const a = save("a");
		const b = save("b");
		await Promise.all([a, b]);
		expect(sentValues).toEqual(["a", "b"]);
	});

	test("a save after the queue is empty goes out on its own", async () => {
		const sentValues: number[] = [];
		const save = latestOnly((value: number) => {
			sentValues.push(value);
			return Promise.resolve();
		});
		await save(1);
		await save(2);
		expect(sentValues).toEqual([1, 2]);
	});
});
