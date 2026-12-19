"use client";

// The signed-in viewer's part in the hunt (GET /api/legends/me): damage,
// rank, tier and vote per legend. One query for every part of the page that
// shows it (the roster cards, the reward track, the vote), asked only while
// signed in. POST /api/legends/vote answers the same shape, so a vote puts
// its answer straight into this query.
import { type LegendsMe, legendsMeSchema } from "@hype/contracts/legends-hunt";
import { useQuery } from "@tanstack/react-query";

import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

export const LEGENDS_ME_PATH = "/api/legends/me";
export const LEGENDS_ME_KEY = ["legends", "me"] as const;

/** The viewer's part in the hunt, or null on any failure (401, 404, shape). */
export async function fetchLegendsMe(): Promise<LegendsMe | null> {
	try {
		const answer = legendsMeSchema.safeParse(
			await api.get<unknown>(LEGENDS_ME_PATH)
		);
		return answer.success ? answer.data : null;
	} catch {
		return null;
	}
}

export type LegendYou = LegendsMe["legends"][number];

/**
 * `signedIn` from the site's viewer; `you` is the viewer's row of the legend
 * in `slot` (undefined signed out, before the answer or on failure);
 * `ready` once the answer came (or there is nothing to ask).
 */
export function useLegendYou(slot: number): {
	ready: boolean;
	signedIn: boolean;
	you: LegendYou | undefined;
} {
	const { data: me, isFetched: meFetched } = useMe();
	const signedIn = Boolean(me);
	const { data, isFetched } = useQuery({
		enabled: signedIn,
		queryFn: fetchLegendsMe,
		queryKey: LEGENDS_ME_KEY,
		retry: false,
		staleTime: 30_000,
	});
	return {
		ready: signedIn ? isFetched : meFetched || me === null,
		signedIn,
		you: signedIn ? data?.legends.find((l) => l.slot === slot) : undefined,
	};
}
