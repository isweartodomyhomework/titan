/*
 * The card stack's reduced-motion preference and whether it is in view.
 * Ported from Update Night's attachment carousel (Bencho's Carousel block,
 * MIT, Lorenzo Cabra, see LICENSE in this folder).
 */

import type { RefObject } from "react";
import { useEffect, useState, useSyncExternalStore } from "react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(onChange: () => void) {
	const query = window.matchMedia(REDUCED_MOTION);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

/** True when the person asked the system for less motion. */
export function useReducedMotion(): boolean {
	return useSyncExternalStore(
		subscribeToMotion,
		() => window.matchMedia(REDUCED_MOTION).matches,
		() => false
	);
}

/** How far outside the screen a stack still counts as in view. */
const IN_VIEW_MARGIN = "120px";

/** True while the element is on screen or about to be: only then it animates. */
export function useInView(element: RefObject<Element | null>): boolean {
	const [inView, setInView] = useState(false);
	useEffect(() => {
		const el = element.current;
		if (!el || typeof IntersectionObserver === "undefined") {
			setInView(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					setInView(entry.isIntersecting);
				}
			},
			{ rootMargin: IN_VIEW_MARGIN }
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, [element]);
	return inView;
}
