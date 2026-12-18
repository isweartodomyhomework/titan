"use client";

// MercScene loaded only in the browser and only where a page shows it, so
// the three.js stage stays out of the page's first load.
import dynamic from "next/dynamic";

export const LazyMercScene = dynamic(
	() => import("./merc-scene").then((module) => module.MercScene),
	{
		loading: () => (
			<div className="aspect-video w-full rounded-[12px] bg-muted" />
		),
		ssr: false,
	}
);
