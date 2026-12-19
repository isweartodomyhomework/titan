// The phone profile sheet (#808) and the links that open it meet here, so a
// PlayerLink can open the sheet without loading the sheet's own code.

type SheetListener = (steamId: string) => void;
const sheetListeners = new Set<SheetListener>();

/** Opens the phone sheet; false when none is mounted (yet). */
export function openProfileSheet(steamId: string): boolean {
	for (const listener of sheetListeners) {
		listener(steamId);
	}
	return sheetListeners.size > 0;
}

/** The mounted sheet listens here; the returned function stops it. */
export function onProfileSheetOpen(listener: SheetListener): () => void {
	sheetListeners.add(listener);
	return () => {
		sheetListeners.delete(listener);
	};
}
