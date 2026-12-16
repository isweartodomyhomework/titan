import { useSyncExternalStore } from "react";

// A page that is showing something in its own time (a draw that is still
// running) holds back the windows that open by themselves, such as the one
// for new items (components/notify/found-items.tsx). They open once it lets go.

let holds = 0;
const listeners = new Set<() => void>();

function change(by: number) {
	holds += by;
	for (const listener of listeners) {
		listener();
	}
}

/** Holds them back until the returned function is called. */
export function holdWindows(): () => void {
	let held = true;
	change(1);
	return () => {
		if (held) {
			held = false;
			change(-1);
		}
	};
}

export const windowsHeld = () => holds > 0;

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function useWindowsHeld(): boolean {
	return useSyncExternalStore(subscribe, windowsHeld, () => false);
}
