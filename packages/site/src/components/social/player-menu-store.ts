/** Where a player was right-clicked, for the site's one player menu. */
export interface PlayerMenuTarget {
	/** The page the link opens (their profile unless the link says otherwise). */
	href: string;
	steamId: string;
	x: number;
	y: number;
}

type Listener = (target: PlayerMenuTarget) => void;

let listener: Listener | null = null;

/** The mounted menu (components/social/player-menu.tsx) takes the requests. */
export function onPlayerMenu(next: Listener): () => void {
	listener = next;
	return () => {
		if (listener === next) {
			listener = null;
		}
	};
}

/** Opens the player menu; false when it is not loaded (keep the browser's). */
export function openPlayerMenu(target: PlayerMenuTarget): boolean {
	if (!listener) {
		return false;
	}
	listener(target);
	return true;
}
