/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { readHeaders, sendWithProgress } from "@/lib/upload-request";

/** The parts of an XMLHttpRequest that an upload uses. */
function fakeRequest() {
	const headers = new Map<string, string>();
	const state = { aborted: false, body: null as unknown, opened: "" };
	const request = {
		abort: () => {
			state.aborted = true;
			request.onabort?.();
		},
		getAllResponseHeaders: () =>
			"content-type: application/json\r\nx-request-id: a:b\r\n",
		onabort: null as (() => void) | null,
		onerror: null as (() => void) | null,
		onload: null as (() => void) | null,
		open: (method: string, path: string) => {
			state.opened = `${method} ${path}`;
		},
		responseText: "",
		send: (body: unknown) => {
			state.body = body;
		},
		setRequestHeader: (name: string, value: string) => {
			headers.set(name, value);
		},
		status: 0,
		statusText: "",
		upload: {
			onload: null as (() => void) | null,
			onprogress: null as
				| ((event: {
						lengthComputable: boolean;
						loaded: number;
						total: number;
				  }) => void)
				| null,
		},
	};
	const create = () => request as unknown as XMLHttpRequest;
	const answer = (status: number, text: string) => {
		request.status = status;
		request.responseText = text;
		request.onload?.();
	};
	return { answer, create, headers, request, state };
}

describe("an upload that shows its progress", () => {
	test("sends the body and tells how much of it is out", async () => {
		const { answer, create, headers, request, state } = fakeRequest();
		const seen: number[] = [];
		const body = new FormData();
		const work = sendWithProgress((part) => seen.push(part), create)(
			"/api/media/uploads",
			{ body, headers: { Accept: "application/json" }, method: "POST" }
		);
		request.upload.onprogress?.({
			lengthComputable: true,
			loaded: 25,
			total: 100,
		});
		request.upload.onprogress?.({
			lengthComputable: false,
			loaded: 30,
			total: 0,
		});
		request.upload.onload?.();
		answer(201, '{"ok":true}');
		const response = await work;
		expect(seen).toEqual([0.25, 1]);
		expect(state.opened).toBe("POST /api/media/uploads");
		expect(state.body).toBe(body);
		expect(headers.get("accept")).toBe("application/json");
		expect(response.status).toBe(201);
		expect(response.headers.get("x-request-id")).toBe("a:b");
		expect(await response.json()).toEqual({ ok: true });
	});

	test("a refusal is an answer, not an error", async () => {
		const { answer, create } = fakeRequest();
		const work = sendWithProgress(() => undefined, create)("/x", {});
		answer(503, '{"code":"MEDIA_STORAGE_FULL"}');
		expect((await work).ok).toBe(false);
	});

	test("an answer without a body", async () => {
		const { answer, create } = fakeRequest();
		const work = sendWithProgress(() => undefined, create)("/x", {});
		answer(204, "");
		expect((await work).status).toBe(204);
	});

	test("no connection fails as fetch does", async () => {
		const { create, request } = fakeRequest();
		const work = sendWithProgress(() => undefined, create)("/x", {});
		request.onerror?.();
		await expect(work).rejects.toBeInstanceOf(TypeError);
	});

	test("stops with its signal, also before it began", async () => {
		const { create, state } = fakeRequest();
		const controller = new AbortController();
		const { signal } = controller;
		const send = sendWithProgress(() => undefined, create);
		const work = send("/x", { signal });
		controller.abort(new Error("taken out"));
		await expect(work).rejects.toThrow("taken out");
		expect(state.aborted).toBe(true);
		await expect(send("/x", { signal })).rejects.toThrow("taken out");
	});
});

test("header lines", () => {
	const headers = readHeaders("A: 1\r\nb:2\r\nnothing\r\n");
	expect([...headers]).toEqual([
		["a", "1"],
		["b", "2"],
	]);
});
