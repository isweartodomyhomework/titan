import type { ReactNode } from "react";
import { createContext, useContext, useMemo } from "react";

import { useInstallQueue } from "../lib/install-queue";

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
 * Downloads share it. It runs in Rust (lib/install-queue.ts), so it keeps
 * going after the page changes, or while the window is gone (#1101).
 */
export function InstallProvider({ children }: { children: ReactNode }) {
	const { busy, drop, enqueue, queued } = useInstallQueue();
	const value = useMemo(
		() => ({ busy, drop, enqueue, queued }),
		[busy, drop, enqueue, queued]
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
