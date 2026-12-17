/**
 * A request that tells how much of its body has been sent, which `fetch`
 * cannot. It answers a `Response`, so the API client reads it like any other.
 * Loaded on demand with the first picture that shows its progress.
 */

/** Statuses a `Response` may not have a body with. */
const NO_BODY = new Set([204, 205, 304]);

/** The answer's header lines, as `Headers`. */
export function readHeaders(text: string): Headers {
	const headers = new Headers();
	for (const line of text.split("\r\n")) {
		const colon = line.indexOf(":");
		if (colon > 0) {
			headers.append(line.slice(0, colon), line.slice(colon + 1).trim());
		}
	}
	return headers;
}

/** `fetch` for one upload, with `onSent` from 0 to 1 as the body goes out. */
export function sendWithProgress(
	onSent: (fraction: number) => void,
	create: () => XMLHttpRequest = () => new XMLHttpRequest()
): (path: string, init: RequestInit) => Promise<Response> {
	return (path, init) =>
		new Promise((resolve, reject) => {
			const { signal } = init;
			if (signal?.aborted) {
				reject(signal.reason);
				return;
			}
			const request = create();
			request.open(init.method ?? "GET", path);
			new Headers(init.headers).forEach((value, name) => {
				request.setRequestHeader(name, value);
			});
			const stop = () => request.abort();
			const done = () => signal?.removeEventListener("abort", stop);
			signal?.addEventListener("abort", stop, { once: true });
			request.upload.onprogress = (event) => {
				if (event.lengthComputable && event.total > 0) {
					onSent(Math.min(1, event.loaded / event.total));
				}
			};
			request.upload.onload = () => onSent(1);
			request.onload = () => {
				done();
				resolve(
					new Response(
						NO_BODY.has(request.status) ? null : request.responseText,
						{
							headers: readHeaders(request.getAllResponseHeaders()),
							status: request.status,
							statusText: request.statusText,
						}
					)
				);
			};
			request.onerror = () => {
				done();
				// What `fetch` throws when the network fails.
				reject(new TypeError("Failed to fetch"));
			};
			request.onabort = () => {
				done();
				reject(
					signal?.reason ?? new DOMException("Upload stopped", "AbortError")
				);
			};
			request.send(init.body as XMLHttpRequestBodyInit | null);
		});
}
