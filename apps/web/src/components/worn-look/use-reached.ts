"use client";

import { type RefObject, useEffect, useState } from "react";

/** How far below the screen (px) still counts as reached. */
const AHEAD = 400;

/**
 * True once the element is on the screen or just under it, and from then on.
 * The card's 3D code, catalogue and models wait for this: on a phone the card
 * is far down the profile, and most visitors never get there.
 */
export function useReached(ref: RefObject<HTMLElement | null>): boolean {
	const [reached, setReached] = useState(false);
	useEffect(() => {
		const element = ref.current;
		if (!element || reached) {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					setReached(true);
				}
			},
			{ rootMargin: `${AHEAD}px 0px` }
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [reached, ref]);
	return reached;
}
