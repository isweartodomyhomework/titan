"use client";

/**
 * Active time on titan.tf and in Titan Desktop (its site pages are this site)
 * toward the weekly 10/25/50 h rewards (#1206). Every 30 s, while this tab is
 * visible and was used in the last 3 minutes, it tells the server; the server
 * credits one minute a minute per player (never while a game session counts
 * it) and grants a tier the moment the hours reach it. A granted tier shows a
 * toast here and the items in the found-items window, like any other reward.
 * Not mounted in the game's MOTD panel: game time counts there already.
 */
import type {
	DailiesState,
	PlaytimeBeatResponse,
} from "@hype/contracts/progression";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { claimPresenceBeat } from "@/components/core/presence-throttle";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import {
	ACTIVE_BEAT_GAP_MS,
	ACTIVE_BEAT_KEY,
	ACTIVE_BEAT_MS,
	grantedToast,
	isActiveNow,
} from "./weekly-playtime-model";

const DAILIES_KEY = ["progression", "dailies"] as const;
const FOUND_KEY = ["inventory", "found"] as const;
const INPUT_EVENTS = [
	"keydown",
	"pointerdown",
	"pointermove",
	"scroll",
	"touchstart",
	"wheel",
] as const;

function storage(): Storage | null {
	try {
		return window.localStorage;
	} catch {
		return null;
	}
}

export function ActiveTimeBeat() {
	const { data: me } = useMe();
	const signedIn = Boolean(me);
	const queryClient = useQueryClient();

	useEffect(() => {
		if (!signedIn) {
			return;
		}
		// Opening or moving to a page is use.
		let lastInputAt = Date.now();
		const mark = () => {
			lastInputAt = Date.now();
		};
		const listen = { capture: true, passive: true };
		for (const name of INPUT_EVENTS) {
			window.addEventListener(name, mark, listen);
		}
		const answer = (res: PlaytimeBeatResponse) => {
			queryClient.setQueryData<DailiesState>(DAILIES_KEY, (state) =>
				state ? { ...state, weeklyHours: res.weeklyHours } : state
			);
			if (res.granted.length === 0) {
				return;
			}
			const { description, title } = grantedToast(res.granted);
			toast.success(title, { description });
			queryClient.invalidateQueries({ queryKey: DAILIES_KEY });
			queryClient.invalidateQueries({ queryKey: FOUND_KEY });
		};
		const beat = () => {
			const now = Date.now();
			const hidden = document.visibilityState !== "visible";
			if (!isActiveNow({ hidden, lastInputAt, now })) {
				return;
			}
			if (
				!claimPresenceBeat(storage(), now, ACTIVE_BEAT_KEY, ACTIVE_BEAT_GAP_MS)
			) {
				return;
			}
			api
				.post<PlaytimeBeatResponse>("/api/progression/dailies/playtime")
				.then(answer)
				.catch(() => undefined);
		};
		const timer = window.setInterval(beat, ACTIVE_BEAT_MS);
		return () => {
			window.clearInterval(timer);
			for (const name of INPUT_EVENTS) {
				window.removeEventListener(name, mark, listen);
			}
		};
	}, [signedIn, queryClient]);

	return null;
}
