"use client";

import type { LegendsHunt } from "@hype/contracts/legends-hunt";
import { createContext, type ReactNode, useContext } from "react";

import type { BrowserResponse } from "@/components/servers/types";
import type { HomePanel } from "@/components/social/types";

/**
 * What the page already read on the server for the first HTML (the timeline,
 * components/social/timeline.tsx): the widgets that show it start from it
 * instead of a loading bar, then refresh on their own.
 */
export interface WidgetSeed {
	/** The open legend hunt (lib/legends-hunt.ts), or null. */
	hunt: LegendsHunt | null;
	/** GET /api/social/home: news. */
	panel: HomePanel | null;
	/** GET /api/servers. */
	servers: BrowserResponse | null;
}

const EMPTY: WidgetSeed = { hunt: null, panel: null, servers: null };

const Ctx = createContext<WidgetSeed>(EMPTY);

export function WidgetSeedProvider({
	children,
	seed,
}: {
	children: ReactNode;
	seed: WidgetSeed;
}) {
	return <Ctx value={seed}>{children}</Ctx>;
}

export const useWidgetSeed = (): WidgetSeed => useContext(Ctx);
