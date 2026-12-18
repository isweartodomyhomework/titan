import type { LegendsHunt } from "@hype/contracts/legends-hunt";
import { cn } from "@hype/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { UPDATE_NAME, UPDATE_SLUG } from "./legends-data";
import { TitanCrest } from "./legends-glyphs";
import { huntStripWords } from "./legends-hunt-strip";
import "./legends.css";
import "./legends-story.css";
import "./legends-strip.css";

/**
 * A strip that points at the major update page (patch notes and similar).
 * `compact` fits a narrow column (the home page's right column): smaller
 * name, an arrow in place of "Read the story". While the legend hunt is on
 * (`hunt`, from lib/legends-hunt.ts), it is the hunt's card instead: the
 * count, who is awake or wakes next, and a link straight to the fight.
 */
export function LegendsBanner({
	compact = false,
	hunt = null,
	nowMs = 0,
	className,
}: {
	compact?: boolean;
	/** The open hunt, or null for the plain update strip. */
	hunt?: LegendsHunt | null;
	/** The page's clock for "wakes in" (the server's request time). */
	nowMs?: number;
	className?: string;
}) {
	const words = hunt
		? huntStripWords(hunt, nowMs)
		: { go: "Read the story", kicker: "Major update", name: UPDATE_NAME };
	return (
		<Link
			className={cn("rotl-strip", compact && "rotl-strip--compact", className)}
			data-legends-strip={hunt ? "hunt" : "update"}
			href={`/${UPDATE_SLUG}${hunt ? "#legends" : ""}` as Route}
		>
			<svg
				aria-hidden="true"
				className="rotl-strip-crest"
				viewBox="-60 -60 120 120"
			>
				<TitanCrest />
			</svg>
			<span className="rotl-strip-text">
				<span className="rotl-strip-kicker">{words.kicker}</span>
				<span className="rotl-strip-name">{words.name}</span>
			</span>
			<span className="rotl-strip-go">
				{compact ? null : words.go}
				<ArrowRightIcon aria-hidden="true" className="size-4" />
			</span>
		</Link>
	);
}
