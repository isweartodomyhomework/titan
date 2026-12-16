import { useCallback, useRef, useState } from "react";

/**
 * Installs packs one after another (Install all, a section's Install all).
 * `drop` empties the queue, or takes some keys out of it, so Cancel all stops
 * what has not started yet; the running pack is cancelled by the backend.
 */
export function useInstallQueue(install: (key: string) => Promise<unknown>) {
	const pending = useRef<string[]>([]);
	const draining = useRef<boolean>(false);
	const [queued, setQueued] = useState<string[]>([]);
	const sync = useCallback(() => setQueued([...pending.current]), []);

	const drain = useCallback(async () => {
		if (draining.current) {
			return;
		}
		draining.current = true;
		try {
			let key = pending.current.shift();
			while (key !== undefined) {
				sync();
				// biome-ignore lint/performance/noAwaitInLoops: one pack at a time by design
				await install(key).catch(() => undefined);
				key = pending.current.shift();
			}
		} finally {
			draining.current = false;
			sync();
		}
	}, [install, sync]);

	const enqueue = useCallback(
		(keys: string[]) => {
			for (const key of keys) {
				if (!pending.current.includes(key)) {
					pending.current.push(key);
				}
			}
			sync();
			drain();
		},
		[drain, sync]
	);

	const drop = useCallback(
		(keys?: string[]) => {
			pending.current = keys
				? pending.current.filter((k) => !keys.includes(k))
				: [];
			sync();
		},
		[sync]
	);

	return { drop, enqueue, queued };
}
