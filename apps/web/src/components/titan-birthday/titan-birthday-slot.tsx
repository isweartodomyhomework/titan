"use client";

import {
	titanBirthdayNow,
	titanHatId,
} from "@hype/contracts/flair-titan-birthday";
import { useEffect, useState } from "react";

import { useMyFlair } from "@/components/flair/use-my-flair";
import {
	parseTitanBirthdayPreview,
	TITAN_BIRTHDAY_AUTO,
	TITAN_BIRTHDAY_PREVIEW_KEY,
	TITAN_BIRTHDAY_QUERY,
	titanBirthdayPreviewNow,
} from "@/lib/titan-birthday-preview";

import { TitanBirthdayBanner } from "./titan-birthday-banner";

function readPreview(): string | null {
	try {
		return sessionStorage.getItem(TITAN_BIRTHDAY_PREVIEW_KEY);
	} catch {
		return null;
	}
}

function writePreview(value: string | null) {
	try {
		if (value) {
			sessionStorage.setItem(TITAN_BIRTHDAY_PREVIEW_KEY, value);
		} else {
			sessionStorage.removeItem(TITAN_BIRTHDAY_PREVIEW_KEY);
		}
	} catch {
		// Storage blocked: the preview holds for this page only.
	}
}

/**
 * The time the banner reads: the server's `now`, or a `?titan-birthday=`
 * preview applied after hydration (it lasts for the tab, `auto` ends it).
 */
function useBannerNow(now: number): number {
	const [shown, setShown] = useState(now);
	useEffect(() => {
		const query = parseTitanBirthdayPreview(
			new URLSearchParams(window.location.search).get(TITAN_BIRTHDAY_QUERY)
		);
		if (query === TITAN_BIRTHDAY_AUTO) {
			writePreview(null);
		} else if (query !== null) {
			writePreview(String(query));
		}
		const stored = query ?? parseTitanBirthdayPreview(readPreview());
		const preview = typeof stored === "number" ? stored : null;
		setShown(titanBirthdayPreviewNow(now, preview));
	}, [now]);
	return shown;
}

/** Signed in: /api/flair/mine gives the year's hat in the week (flair.ts). */
function OwnedBanner({ now }: { now: number }) {
	const { mine } = useMyFlair();
	const day = titanBirthdayNow(now);
	const owned =
		day !== null && (mine.data?.owned.includes(titanHatId(day.year)) ?? false);
	return <TitanBirthdayBanner now={now} owned={owned} />;
}

/**
 * Titan's birthday banner on the home page, 10 to 16 November from 2027.
 * Nothing renders outside the week, so the flair query only runs in it.
 */
export function TitanBirthdaySlot({
	now,
	signedIn,
}: {
	now: number;
	signedIn: boolean;
}) {
	const shown = useBannerNow(now);
	if (!titanBirthdayNow(shown)) {
		return null;
	}
	return (
		<div className="mb-6">
			{signedIn ? (
				<OwnedBanner now={shown} />
			) : (
				<TitanBirthdayBanner now={shown} />
			)}
		</div>
	);
}
