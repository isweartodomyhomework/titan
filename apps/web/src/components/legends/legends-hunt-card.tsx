"use client";

// The legend hunt on the home page's right panel (#996): the legend on the
// stage (the boss card's pick) as their own 3D merc, in their team's light
// and their real loadout, with the seven marks under their feet telling how
// the hunt stands. The merc's code and models load only once the card is on
// screen; until then, and when WebGL is missing or the model fails, the same
// render as a saved cut-out stands in, so the card is never a blank box.
// The stage holds still with reduced motion (@hype/tf-stage) and stops
// drawing off screen. Drag turns the merc; the words below are the link.

import type { LegendsHunt } from "@hype/contracts/legends-hunt";
import type { MercSpec } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type CSSProperties, useMemo, useRef, useState } from "react";

import { BACKDROP } from "@/components/tf2/merc-poster";
import type { MercStageState } from "@/components/tf2/merc-stage-view";
import { useCatalog } from "@/components/tf2/use-catalog";
import { useReached } from "@/components/worn-look/use-reached";
import { UPDATE_SLUG } from "./legends-data";
import { type HuntCardPick, huntCardPick } from "./legends-hunt-card-pick";
import type { SevenLegend } from "./legends-seven-data";
import { sevenSpec } from "./legends-seven-spec";
import "./legends.css";
import "./legends-hunt-card.css";

const MercStageView = dynamic(
	() => import("@/components/tf2/merc-stage-view").then((m) => m.MercStageView),
	{ loading: () => null, ssr: false }
);

const TEAM_COLOUR = {
	blu: "var(--tf2-blu)",
	red: "var(--tf2-red)",
} as const;

const MARK_WORDS = {
	asleep: "asleep",
	awake: "awake",
	beaten: "beaten",
	escaped: "got away",
} as const;

/** The merc on the stage, once the card has been reached. */
function HuntMerc({
	legend,
	onState,
}: {
	legend: SevenLegend;
	onState: (state: MercStageState) => void;
}) {
	const { catalog, state } = useCatalog(legend.cls);
	const spec = useMemo(
		(): MercSpec | null => (catalog ? sevenSpec(catalog, legend) : null),
		[catalog, legend]
	);
	if (state === "failed") {
		return null;
	}
	return spec ? (
		<MercStageView
			className="rotl-hc-canvas"
			label={`${legend.name} in their loadout`}
			onState={onState}
			spec={spec}
		/>
	) : null;
}

/** Where the stage's legend stands now, over the stage's top left. */
function StageChip({ pick }: { pick: HuntCardPick }) {
	if (pick.state === "target") {
		const phase = pick.legend.fight?.phaseLabel;
		return (
			<span className="rotl-hc-chip" data-state="target">
				Target{phase ? <span>{phase}</span> : null}
			</span>
		);
	}
	return (
		<span className="rotl-hc-chip">
			{pick.state === "defeated" ? "Beaten" : "Up next"}
		</span>
	);
}

/** The seven marks: the stage's legend lit, the others by their state. */
function HuntMarks({ pick }: { pick: HuntCardPick }) {
	return (
		<ol
			aria-label={`The seven legends: ${pick.beaten} beaten`}
			className="rotl-hc-marks"
		>
			{pick.marks.map((mark) => (
				<li
					data-state={mark.state}
					data-team={mark.state === "stage" ? pick.seven.team : undefined}
					key={mark.numeral}
				>
					<span aria-hidden="true">{mark.numeral}</span>
					<span className="sr-only">
						{mark.name},{" "}
						{mark.state === "stage" ? "on the stage" : MARK_WORDS[mark.state]}
					</span>
				</li>
			))}
		</ol>
	);
}

/** The card for an open hunt, or null (the widget keeps the poster then). */
export function LegendsHuntCard({
	hunt,
	nowMs,
	className,
}: {
	hunt: LegendsHunt | null;
	nowMs: number;
	className?: string;
}) {
	const pick = useMemo(() => huntCardPick(hunt, nowMs), [hunt, nowMs]);
	const stageRef = useRef<HTMLDivElement>(null);
	const reached = useReached(stageRef);
	const [merc, setMerc] = useState<MercStageState>("loading");
	if (!pick) {
		return null;
	}
	const { seven } = pick;
	const style = {
		...BACKDROP,
		"--brand": TEAM_COLOUR[seven.team],
	} as CSSProperties;
	return (
		<article
			aria-label="Legend hunt"
			className={cn("rotl-hc", className)}
			data-state={pick.state}
			data-team={seven.team}
		>
			<div className="rotl-hc-stage" ref={stageRef} style={style}>
				<span aria-hidden="true" className="rotl-hc-numeral">
					{seven.numeral}
				</span>
				{/* biome-ignore lint/performance/noImgElement: a cut-out with see-through edges, already sized. */}
				<img
					alt=""
					className="rotl-hc-still"
					data-hidden={merc === "ready" ? "" : undefined}
					decoding="async"
					height={1000}
					src={seven.poster}
					width={640}
				/>
				{reached ? <HuntMerc legend={seven} onState={setMerc} /> : null}
				<StageChip pick={pick} />
				<HuntMarks pick={pick} />
			</div>
			<Link className="rotl-hc-text" href={`/${UPDATE_SLUG}#legends` as Route}>
				<span className="rotl-hc-kicker">{pick.kicker}</span>
				<span className="rotl-hc-name">{pick.name}</span>
				<span className="rotl-hc-go">
					<span className="sr-only">{pick.go}</span>
					<ArrowRightIcon aria-hidden="true" className="size-4" />
				</span>
			</Link>
		</article>
	);
}
