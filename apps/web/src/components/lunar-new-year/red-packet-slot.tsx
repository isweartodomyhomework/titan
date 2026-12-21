"use client";

import { lunarNewYearNow } from "@hype/contracts/lunar-new-year";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
	INVENTORY_KEY,
	toastError,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";
import {
	LUNAR_NEW_YEAR_AUTO,
	LUNAR_NEW_YEAR_PREVIEW_KEY,
	LUNAR_NEW_YEAR_QUERY,
	lunarNewYearPreviewNow,
	parseLunarNewYearPreview,
} from "@/lib/lunar-new-year-preview";
import { toast } from "@/lib/toast";

import {
	RedPacketBanner,
	type RedPacketBannerState,
} from "./red-packet-banner";

const PATH = "/api/inventory/red-packet";

interface RedPacketStatus {
	claimed: boolean;
	eligible: boolean;
	year: number | null;
}

function readPreview(): string | null {
	try {
		return sessionStorage.getItem(LUNAR_NEW_YEAR_PREVIEW_KEY);
	} catch {
		return null;
	}
}

function writePreview(value: string | null) {
	try {
		if (value) {
			sessionStorage.setItem(LUNAR_NEW_YEAR_PREVIEW_KEY, value);
		} else {
			sessionStorage.removeItem(LUNAR_NEW_YEAR_PREVIEW_KEY);
		}
	} catch {
		// Storage blocked: the preview holds for this page only.
	}
}

/**
 * The time the banner reads: the server's `now`, or a `?lunar-new-year=`
 * preview applied after hydration (it lasts for the tab, `auto` ends it).
 */
function useBannerNow(now: number): number {
	const [shown, setShown] = useState(now);
	useEffect(() => {
		const query = parseLunarNewYearPreview(
			new URLSearchParams(window.location.search).get(LUNAR_NEW_YEAR_QUERY)
		);
		if (query === LUNAR_NEW_YEAR_AUTO) {
			writePreview(null);
		} else if (query !== null) {
			writePreview(String(query));
		}
		const stored = query ?? parseLunarNewYearPreview(readPreview());
		const preview = typeof stored === "number" ? stored : null;
		setShown(lunarNewYearPreviewNow(now, preview));
	}, [now]);
	return shown;
}

/** Signed in during the festival: GET/POST /api/inventory/red-packet. */
function ClaimBanner({ now }: { now: number }) {
	const invalidate = useInvalidateInventory();
	const status = useQuery({
		queryFn: () => api.get<RedPacketStatus>(PATH),
		queryKey: [...INVENTORY_KEY, "red-packet"],
	});
	const claim = useMutation({
		mutationFn: () => api.post<{ year: number }>(PATH),
		onError: toastError,
		onSuccess: async () => {
			toast.success("A red packet is in your inventory. Happy Lunar New Year!");
			await invalidate();
		},
	});
	let state: RedPacketBannerState = "loading";
	if (status.data?.claimed) {
		state = "claimed";
	} else if (status.data) {
		state = status.data.eligible ? "ready" : "need-play";
	}
	return (
		<RedPacketBanner
			now={now}
			onClaim={() => claim.mutate()}
			pending={claim.isPending}
			state={state}
		/>
	);
}

/**
 * The Lunar New Year banner on the home page (#187), 6 to 20 February 2027
 * and each festival after. Nothing renders outside it, so the status query
 * only runs in the festival. A preview shows the banner with its button off.
 */
export function RedPacketSlot({
	now,
	signedIn,
}: {
	now: number;
	signedIn: boolean;
}) {
	const shown = useBannerNow(now);
	if (!lunarNewYearNow(shown)) {
		return null;
	}
	let banner = <RedPacketBanner now={shown} state="signed-out" />;
	if (!lunarNewYearNow(now)) {
		banner = <RedPacketBanner now={shown} state="preview" />;
	} else if (signedIn) {
		banner = <ClaimBanner now={shown} />;
	}
	return <div className="mb-6">{banner}</div>;
}
