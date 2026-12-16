// A `site_api` answer (src-tauri/src/site_api.rs) as the `Response` the
// website's client reads. Pure, unit tested (answer.test.ts).

export interface SiteCall {
	body: string | null;
	idempotencyKey: string | null;
	method: string;
	path: string;
}

export interface SiteAnswer {
	body: string;
	contentType: string | null;
	requestId: string | null;
	retryAfter: string | null;
	status: number;
}

/** No body for these, whatever the API sent. */
const EMPTY = new Set([204, 205, 304]);

/** Rejects like `fetch` when `signal` aborts first. */
export function abortable<T>(work: Promise<T>, signal?: AbortSignal | null) {
	if (!signal) {
		return work;
	}
	const aborted = () =>
		signal.reason ?? new DOMException("The call was stopped.", "AbortError");
	if (signal.aborted) {
		return Promise.reject(aborted());
	}
	return new Promise<T>((resolve, reject) => {
		const stop = () => reject(aborted());
		signal.addEventListener("abort", stop, { once: true });
		work.then(resolve, reject).finally(() => {
			signal.removeEventListener("abort", stop);
		});
	});
}

export function toResponse(answer: SiteAnswer): Response {
	const headers = new Headers();
	if (answer.contentType) {
		headers.set("content-type", answer.contentType);
	}
	if (answer.requestId) {
		headers.set("x-request-id", answer.requestId);
	}
	if (answer.retryAfter) {
		headers.set("retry-after", answer.retryAfter);
	}
	const body = EMPTY.has(answer.status) ? null : answer.body;
	return new Response(body, { headers, status: answer.status });
}
