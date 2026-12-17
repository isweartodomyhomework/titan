"use client";

import dynamic from "next/dynamic";

/*
 * The landing page's interactive parts, all below the fold: the server still
 * draws them, their JS comes in chunks of its own, so signed-in visitors of
 * `/` (the timeline) do not load them at all.
 */

export const EarnCalculator = dynamic(() =>
	import("./earn-calculator").then((m) => m.EarnCalculator)
);

export const LandingQuestion = dynamic(() =>
	import("./landing-question").then((m) => m.LandingQuestion)
);

export const PracticeSafe = dynamic(() =>
	import("./practice-safe").then((m) => m.PracticeSafe)
);

export const ScenesReel = dynamic(() =>
	import("./scenes-reel").then((m) => m.ScenesReel)
);
