// The advent calendar's one read, shared by the calendar page and the home
// panel's Advent card, so opening a door on the page updates the card too.
// Kept apart from advent-calendar.tsx so the home bundle stays small.
import type { AdventState } from "@hype/contracts/advent";

import { api } from "@/lib/api-client";

export const ADVENT_QUERY_KEY = ["advent"] as const;

/** GET /api/advent: the calendar (null when none) and the signed-in viewer. */
export const fetchAdvent = (): Promise<AdventState> =>
	api.get<AdventState>("/api/advent");
