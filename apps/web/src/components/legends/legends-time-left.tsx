"use client";

import { useEffect, useState } from "react";

import { timeLeftText } from "./legends-fight-text";
import { LegendsHuntTime } from "./legends-hunt-time";

/** The count moves every half minute; minutes are the smallest unit shown. */
const TICK_MS = 30_000;

/**
 * Time left until `until` ("5 h 12 min left"), counting down. The server
 * and the hydrating browser render the end time itself (LegendsHuntTime),
 * then the browser swaps in the count. `ended` shows once it has passed.
 */
export function LegendsTimeLeft({
	ended,
	until,
}: {
	ended: string;
	until: string;
}) {
	const [now, setNow] = useState<number | null>(null);
	useEffect(() => {
		setNow(Date.now());
		const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
		return () => window.clearInterval(timer);
	}, []);
	if (now === null) {
		return <LegendsHuntTime value={until} />;
	}
	const left = timeLeftText(Date.parse(until), now);
	const text = left ? `${left} left` : ended;
	return (
		<time dateTime={until} suppressHydrationWarning>
			{text}
		</time>
	);
}
