"use client";

import { useEffect, useState } from "react";

import { useViewerZone } from "@/hooks/use-viewer-zone";
import { zoneLabel } from "@/lib/zone";

const DAYS = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
] as const;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** The next moment at `hour`:00 UTC, on `weekday` (0 is Sunday) when given. */
export function nextUtcReset(now: number, hour = 0, weekday?: number): Date {
	const today = Math.floor(now / DAY_MS) * DAY_MS;
	let at = today + hour * HOUR_MS;
	if (weekday !== undefined) {
		const day = new Date(today).getUTCDay();
		at += ((weekday - day + 7) % 7) * DAY_MS;
	}
	if (at <= now) {
		at += weekday === undefined ? DAY_MS : 7 * DAY_MS;
	}
	return new Date(at);
}

/**
 * One of Titan's resets (the game's clock is UTC): "00:00 UTC", or "Monday
 * 00:00 UTC" with `weekday`, and once the page runs in the browser the
 * viewer's own time with it (#960): "00:00 UTC (8:00 AM SGT)". A viewer on
 * UTC sees the first part only. The server render and hydration print the
 * UTC part, so the markup matches.
 */
export function ResetClock({
	hour = 0,
	weekday,
}: {
	hour?: number;
	weekday?: number;
}) {
	const zone = useViewerZone();
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	const day = weekday === undefined ? "" : `${DAYS[weekday]} `;
	const utc = `${day}${String(hour).padStart(2, "0")}:00 UTC`;
	if (!mounted) {
		return <>{utc}</>;
	}
	const at = nextUtcReset(Date.now(), hour, weekday);
	const label = zoneLabel(at, zone);
	if (!label || label === "UTC") {
		return <>{utc}</>;
	}
	const local = new Intl.DateTimeFormat("en-US", {
		hour: "numeric",
		minute: "2-digit",
		timeZone: zone,
		...(weekday === undefined ? {} : { weekday: "long" }),
	}).format(at);
	return (
		<>
			{utc} ({local} {label})
		</>
	);
}
