"use client";

import dynamic from "next/dynamic";

import { LoadingPart, SKULLET_BLOCK } from "@/components/site/skullet";

import { useOutpostOn } from "./use-outpost-on";

/** The Outpost's frame while its chunk downloads: the title bar and three trades. */
function OpeningOutpost() {
	return (
		<LoadingPart className="space-y-4" label="Opening the Outpost" loading>
			<div className="flex items-center gap-2">
				<h2 className="font-display font-extrabold text-2xl uppercase leading-none">
					The Outpost
				</h2>
			</div>
			{[0, 1, 2].map((row) => (
				<div className="h-36 rounded-xl" key={row} {...SKULLET_BLOCK} />
			))}
		</LoadingPart>
	);
}

/*
 * The Outpost is a chunk of its own, so the Marketplace's other tabs do not
 * download it. It reads its lists in the browser (its address lives in the
 * page link), so the server draws the list's skeleton.
 */
const Outpost = dynamic(() => import("./outpost").then((m) => m.Outpost), {
	loading: OpeningOutpost,
	ssr: false,
});

/**
 * The Outpost holds titan trade posts too (#1356), so it stays open while
 * the server holds TF2 trading off: then it shows titan items alone.
 */
function OpenOutpost() {
	const on = useOutpostOn();
	return on === undefined ? <OpeningOutpost /> : <Outpost tf2={on} />;
}

/** The Marketplace's trading tab; nothing loads while another tab is open. */
export function OutpostTab({ open }: { open: boolean }) {
	return open ? <OpenOutpost /> : null;
}
