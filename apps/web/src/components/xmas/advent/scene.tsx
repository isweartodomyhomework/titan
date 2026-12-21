"use client";

import "./advent.css";
import "./presents.css";

import type { AdventCalendarView, AdventDoor } from "@hype/contracts/advent";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode, RefObject } from "react";

import { round1, XMAS } from "../shared/season";
import { cabinPresents, type PlacedPresent, SCENE } from "./cabin-layout";
import { doorLabel, glyphOf } from "./copy";
import { Glyph } from "./door-glyphs";
import { Hearth } from "./hearth-art";
import { PresentArt, presentGeometry } from "./present-art";
import { PresentDefs } from "./present-wraps";
import {
	CeilingGarland,
	Curtains,
	Painting,
	RoomDefs,
	RoomLight,
	RoomWindow,
	Walls,
} from "./room-art";
import { Tree } from "./tree-art";

const { width: W, height: H } = SCENE;

/** A percentage of the scene, three decimals. */
const pct = (value: number, of: number) =>
	`${Math.round((value / of) * 100_000) / 1000}%`;

/** Where a present's button sits over the drawing. */
export function presentBoxStyle(present: PlacedPresent, pad = 2) {
	const { box } = present;
	return {
		height: pct(box.h + pad * 2, H),
		left: pct(box.x - pad, W),
		top: pct(box.y - pad, H),
		width: pct(box.w + pad * 2, W),
	};
}

/** What an opened present gave, as a paper cut-out standing in the box. */
function OpenedGlyph({
	present,
	kind,
}: {
	present: PlacedPresent;
	kind: ReturnType<typeof glyphOf>;
}) {
	if (!kind) {
		return null;
	}
	const g = presentGeometry(present.present);
	const s = Math.max(0.8, Math.min(1.6, g.w / 46));
	return (
		<g
			transform={`translate(${round1(g.cx + g.dx / 2)} ${round1(g.bodyTop + g.dy / 2 - 10 * s)}) scale(${round1(s * 10) / 10})`}
		>
			<circle fill={XMAS.warmPale} r="12.5" />
			<Glyph kind={kind} />
		</g>
	);
}

/**
 * The fireplace room. The 25 presents are real buttons laid over the
 * drawing, in date order in the document (so a keyboard or a screen reader
 * walks them 1 to 25) and spread over the room to the eye. `children` is
 * drawn over the scene (the unwrap).
 */
export function AdventScene({
	calendar,
	viewer,
	selected,
	busy,
	onPick,
	frameRef,
	children,
}: {
	calendar: AdventCalendarView;
	viewer: { playedTodaySeconds: number } | null;
	selected: number | null;
	/** The present being opened right now, if any. */
	busy: number | null;
	onPick: (day: number) => void;
	frameRef?: RefObject<HTMLDivElement | null>;
	children?: ReactNode;
}) {
	const presents = cabinPresents();
	const byDay = new Map<number, AdventDoor>(
		calendar.doors.map((d) => [d.day, d])
	);
	const marker = presents.find((p) => p.day === selected);
	return (
		<div className="adv-frame scroll-fade-x rounded-3xl" ref={frameRef}>
			<div className="adv-canvas">
				<svg
					aria-hidden="true"
					className="block size-full"
					focusable="false"
					viewBox={`0 0 ${W} ${H}`}
					xmlns="http://www.w3.org/2000/svg"
				>
					<defs>
						<RoomDefs />
						<PresentDefs prefix="adv" />
					</defs>
					<Walls />
					<RoomWindow />
					<Curtains />
					<Painting />
					<CeilingGarland />
					<Hearth />
					<Tree />
					<RoomLight />
					{presents.map((p) => {
						const view = byDay.get(p.day);
						const state = view?.state ?? "future";
						return (
							<g
								data-snow-ready={view?.snowReady ? "true" : undefined}
								key={p.day}
							>
								<PresentArt
									box={p.present}
									day={p.day}
									prefix="adv"
									state={state}
									wrap={p.wrap}
								>
									{state === "opened" ? (
										<OpenedGlyph
											kind={glyphOf(view?.reward ?? null)}
											present={p}
										/>
									) : null}
								</PresentArt>
							</g>
						);
					})}
					{marker ? (
						<path
							className="adv-marker"
							d={`M ${round1(marker.box.x + marker.box.w / 2 - 7)} ${marker.box.y - 14} l 7 8 l 7 -8`}
							fill="none"
							stroke={XMAS.warmPale}
							strokeLinecap="round"
							strokeLinejoin="round"
							strokeWidth="3"
						/>
					) : null}
				</svg>
				{[...presents]
					.sort((a, b) => a.day - b.day)
					.map((p) => {
						const view = byDay.get(p.day);
						if (!view) {
							return null;
						}
						return (
							<button
								aria-busy={busy === p.day ? true : undefined}
								aria-current={selected === p.day ? "true" : undefined}
								aria-label={doorLabel(view, viewer)}
								className={cn(
									"adv-hit rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white"
								)}
								data-day={p.day}
								data-state={view.state}
								key={p.day}
								onClick={() => onPick(p.day)}
								style={{ ...presentBoxStyle(p), zIndex: SLOT_Z.get(p.day) }}
								type="button"
							/>
						);
					})}
				{children}
			</div>
		</div>
	);
}

/** Nearer presents' buttons sit over farther ones where they touch. */
const SLOT_Z = new Map(cabinPresents().map((p, i) => [p.day, i + 1]));
