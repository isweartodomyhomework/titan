"use client";

import { useEffect, useRef, useState } from "react";

import {
	listFlame,
	streakFlame,
	streakIntensity,
	streakTier,
} from "./streak-tiers";

/**
 * The flame itself: a canvas that flame-renderer.ts draws on, placed round
 * the avatar by streak-fire.css. Nothing for 0 or 1 day. `inList`: the lower
 * flame of a small avatar in a list (avatar-fire.tsx).
 *
 * If the renderer cannot load (an old tab after a release), the CSS burns a
 * simpler flame and `onFail` hears why; without it the error goes to the
 * console, so it is never silent.
 */
export function Flame({
	days,
	inList = false,
	onFail,
}: {
	days: number;
	inList?: boolean;
	onFail?: (error: unknown) => void;
}) {
	const tierId = streakTier(days)?.id;
	const intensity = streakIntensity(days);
	const canvas = useRef<HTMLCanvasElement>(null);
	const [plain, setPlain] = useState(false);
	const failRef = useRef(onFail);
	failRef.current = onFail;
	useEffect(() => {
		const el = canvas.current;
		const look = inList ? listFlame(intensity) : streakFlame(intensity);
		if (!(el && look && tierId)) {
			return;
		}
		// The renderer comes as its own chunk, so pages with avatars do not
		// carry it until a flame is lit.
		let stop: (() => void) | undefined;
		let gone = false;
		import("./flame-renderer")
			.then(({ mountFlame }) => {
				if (!gone) {
					stop = mountFlame(el, look);
				}
			})
			.catch((error: unknown) => {
				setPlain(true);
				if (failRef.current) {
					failRef.current(error);
				} else {
					console.error("Streak fire", error);
				}
			});
		return () => {
			gone = true;
			stop?.();
		};
	}, [inList, intensity, tierId]);
	if (intensity === "none") {
		return null;
	}
	return (
		<span
			aria-hidden="true"
			className="streak-fire"
			data-intensity={intensity}
			data-plain={plain ? "" : undefined}
			data-streak-tier={tierId}
		>
			<canvas className="streak-fire__flame" ref={canvas} />
		</span>
	);
}
