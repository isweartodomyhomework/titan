// Downloads a file and hashes the bytes as they stream in (nothing is kept on
// disk): sha256 + size for a content manifest, plus the MD5 a gallery key is
// made from, so a picture can be checked against its key. Used by
// scripts/build-weare-pack.ts.
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

export interface DownloadHash {
	md5: string;
	sha256: string;
	size: number;
}

export interface DownloadOptions {
	/** Attempts in total (default 4); 404/403/410 are not retried. */
	attempts?: number;
	/** Wait before retry n is `backoffMs * 2^(n-1)` (default 1000). */
	backoffMs?: number;
	fetchImpl?: typeof fetch;
	/** Per-attempt timeout (default 5 minutes). */
	timeoutMs?: number;
}

/** A failure retrying cannot fix (the file is not there). */
class PermanentError extends Error {}

const PERMANENT_STATUS = new Set([400, 401, 403, 404, 410]);

async function hashOnce(
	url: string,
	fetchImpl: typeof fetch,
	timeoutMs: number
): Promise<DownloadHash> {
	const response = await fetchImpl(url, {
		redirect: "follow",
		signal: AbortSignal.timeout(timeoutMs),
	});
	if (!(response.ok && response.body)) {
		await response.body?.cancel().catch(() => undefined);
		const message = `HTTP ${response.status}`;
		throw PERMANENT_STATUS.has(response.status)
			? new PermanentError(message)
			: new Error(message);
	}
	const sha256 = createHash("sha256");
	const md5 = createHash("md5");
	let size = 0;
	for await (const chunk of response.body) {
		sha256.update(chunk);
		md5.update(chunk);
		size += chunk.byteLength;
	}
	// A compressed body's length is not the file's.
	const declared = response.headers.get("content-encoding")
		? Number.NaN
		: Number(response.headers.get("content-length") ?? Number.NaN);
	if (Number.isFinite(declared) && declared !== size) {
		throw new Error(`Truncated download (${size} of ${declared} bytes)`);
	}
	return { md5: md5.digest("hex"), sha256: sha256.digest("hex"), size };
}

/** Streams `url` and hashes it, retrying network errors and 5xx / 429. */
export async function downloadHash(
	url: string,
	options: DownloadOptions = {}
): Promise<DownloadHash> {
	const attempts = Math.max(1, options.attempts ?? 4);
	const backoffMs = options.backoffMs ?? 1000;
	const fetchImpl = options.fetchImpl ?? fetch;
	const timeoutMs = options.timeoutMs ?? 300_000;
	let lastError: unknown;
	for (let attempt = 1; attempt <= attempts; attempt += 1) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: retries are sequential
			return await hashOnce(url, fetchImpl, timeoutMs);
		} catch (error) {
			lastError = error;
			if (error instanceof PermanentError || attempt === attempts) {
				break;
			}
			await sleep(backoffMs * 2 ** (attempt - 1));
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Runs `task` over `items` with at most `limit` in flight. Never rejects:
 * each item's error is passed to `task`'s caller through the result list.
 */
export async function mapPool<T, R>(
	items: readonly T[],
	limit: number,
	task: (item: T, index: number) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
	const results: PromiseSettledResult<R>[] = new Array(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const index = next;
			next += 1;
			try {
				// biome-ignore lint/performance/noAwaitInLoops: bounded worker pool
				const value = await task(items[index] as T, index);
				results[index] = { status: "fulfilled", value };
			} catch (reason) {
				results[index] = { reason, status: "rejected" };
			}
		}
	};
	await Promise.all(
		Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker)
	);
	return results;
}
