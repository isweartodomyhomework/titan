// Notification types the open page tells by itself, in its own time. The
// corner notice (components/notify/system-notice.tsx) leaves those out, so it
// does not name the winner of a draw that is still running on screen. The
// bell keeps every one of them.

const told = new Map<string, number>();

/** Call it from an effect; it gives back the way to undo it. */
export function tellHere(types: readonly string[]): () => void {
	for (const type of types) {
		told.set(type, (told.get(type) ?? 0) + 1);
	}
	return () => {
		for (const type of types) {
			told.set(type, (told.get(type) ?? 0) - 1);
		}
	};
}

export function isToldHere(type: string): boolean {
	return (told.get(type) ?? 0) > 0;
}
