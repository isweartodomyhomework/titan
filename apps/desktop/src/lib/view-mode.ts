// Grid, list or compact on the Downloads page, kept on this PC (localStorage).
import { useCallback, useState } from "react";

export type ViewMode = "compact" | "grid" | "list";

export const VIEW_MODE_KEY = "titan.downloads.view";

export function readViewMode(): ViewMode {
	try {
		const saved = localStorage.getItem(VIEW_MODE_KEY);
		return saved === "list" || saved === "compact" ? saved : "grid";
	} catch {
		// Storage blocked: the default.
		return "grid";
	}
}

export function useViewMode(): [ViewMode, (mode: ViewMode) => void] {
	const [mode, setMode] = useState<ViewMode>(readViewMode);
	const save = useCallback((next: ViewMode) => {
		setMode(next);
		try {
			localStorage.setItem(VIEW_MODE_KEY, next);
		} catch {
			// Storage blocked: the choice lasts until the page closes.
		}
	}, []);
	return [mode, save];
}
