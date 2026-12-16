import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useMemo } from "react";

import { useInstallQueue } from "../lib/install-queue";
import { movedNote } from "../lib/moved-packs";
import { keys, useCommand } from "../lib/queries";
import { errorCode } from "../lib/tauri";

interface Installs {
	/** A pack of the queue is being installed. */
	busy: boolean;
	drop: (keys?: string[]) => void;
	enqueue: (keys: string[]) => void;
	queued: string[];
}

const InstallsContext = createContext<Installs | null>(null);

/**
 * The queue behind Install all and Update all, for the whole app: Home and
 * Downloads share it, so it keeps going, and Cancel all still reaches it,
 * after the page changes.
 */
export function InstallProvider({ children }: { children: ReactNode }) {
	// BUSY: the pack was started elsewhere (auto-update, its own row) after
	// the list was computed; it is already being installed.
	const install = useCommand("install_content_pack", [keys.content], {
		quiet: (error) => errorCode(error) === "BUSY",
		success: (r) => movedNote(r.moved) ?? null,
	});
	const { isPending, mutateAsync } = install;
	const { drop, enqueue, queued } = useInstallQueue(
		useCallback((key: string) => mutateAsync({ key }), [mutateAsync])
	);
	const value = useMemo(
		() => ({ busy: isPending, drop, enqueue, queued }),
		[isPending, drop, enqueue, queued]
	);
	return (
		<InstallsContext.Provider value={value}>
			{children}
		</InstallsContext.Provider>
	);
}

export function useInstalls(): Installs {
	const installs = useContext(InstallsContext);
	if (!installs) {
		throw new Error("useInstalls needs an InstallProvider above it");
	}
	return installs;
}
