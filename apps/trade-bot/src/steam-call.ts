// Steam's callback APIs as promises that always settle.
const STEAM_CALL_TIMEOUT_MS = 30_000;

export function withTimeout<T>(
	label: string,
	run: (resolve: (v: T) => void, reject: (e: unknown) => void) => void
): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(
			() => reject(new Error(`${label} timed out`)),
			STEAM_CALL_TIMEOUT_MS
		);
		run(
			(v) => {
				clearTimeout(timer);
				resolve(v);
			},
			(e) => {
				clearTimeout(timer);
				reject(e);
			}
		);
	});
}
