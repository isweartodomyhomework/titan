"use client";

/*
 * A leather wallet whose cards pull out with spring physics (#968).
 *
 * Rebuilt for Titan from "Pocket Pass" by Aashir Zayd (MouseUI, 21st.dev,
 * https://21st.dev/@aashirzayd/components/pocket-pass), used under the MIT
 * License:
 *
 * Copyright (c) Aashir Zayd
 *
 * Permission is hereby granted, free of charge, to any person obtaining a
 * copy of this software and associated documentation files (the "Software"),
 * to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 * FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 * DEALINGS IN THE SOFTWARE.
 */

import { cn } from "@hype/ui/lib/utils";
import {
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";

import { useLook } from "@/hooks/use-look";
import { usePrefersReducedMotion } from "@/hooks/use-seasonal-theme";

import { PocketSprings } from "./pocket-springs";

export const LEATHERS = ["onyx", "saddle", "oxblood", "sage"] as const;
export type Leather = (typeof LEATHERS)[number];

export interface PocketCard {
	/** What is printed on the card below its head strip. */
	body: ReactNode;
	/** The card's colour (any CSS colour); the ink on it is white. */
	color: string;
	/** The head strip that shows above the pocket: art, name, amount. */
	head: ReactNode;
	id: string;
	/** Name for the buttons: "Pull out Credits card". */
	name: string;
	/** Read after the name: "Credits card, $976,402.10". */
	summary: string;
}

// The stack in container units (cqw: hundredths of the wallet's width).
/** Top of the first card; each next card sits one head strip lower. */
const FIRST = 6;
const STEP = 8;
const CARD_H = 62;
/** Where a pulled-out card stops, from the top of the wallet. */
const OPEN_TOP = 2;
/** How far a pulled card's tilt follows the hand, at most (degrees). */
const MAX_TILT = 8;
/** Pull past this share of the way, or flick (px/ms), and the card stays out. */
const PULL_SHARE = 0.4;
const FLICK = 0.35;
/** Push an open card this far down (px) and it goes back in. */
const PUSH_BACK = 40;

const topOf = (index: number) => FIRST + STEP * index;

/**
 * Which card is out once the hand lets go of a dragged one at `y` (px from
 * its place; `low` is all the way out): pulled far or flicked up, it stays
 * out; pushed back or flicked down, it goes in.
 */
function landing(
	d: Drag,
	y: number,
	low: number,
	open: number | null
): number | null {
	if (open === d.index) {
		return y - low > PUSH_BACK || d.vy > FLICK ? null : d.index;
	}
	return -y > PULL_SHARE * -low || d.vy < -FLICK ? d.index : null;
}
const clamp = (value: number, low: number, high: number) =>
	Math.min(high, Math.max(low, value));

interface Drag {
	base: number;
	index: number;
	lastT: number;
	lastY: number;
	moved: boolean;
	pointerId: number;
	startX: number;
	startY: number;
	vy: number;
	width: number;
}

/**
 * The cards stand in a leather pocket with only their head strips showing.
 * Drag a card up (mouse or touch) or press its head to pull it out; drag it
 * back down, press the head again or press Esc to tuck it away. Arrow keys,
 * Home and End move between the heads. A tucked card's face is inert, so Tab
 * only reaches what can be seen. Reduced motion and the Quiet look get a
 * plain slide with no tilt.
 */
export function PocketWallet({
	cards,
	className,
	label,
	leather = "onyx",
	stamp,
}: {
	cards: readonly PocketCard[];
	className?: string;
	/** Names the wallet for screen readers ("Your wallet"). */
	label: string;
	leather?: Leather;
	/** Pressed into the leather of the pocket ("Titan"). */
	stamp?: string;
}) {
	const reduced = usePrefersReducedMotion();
	const { look } = useLook();
	const calm = reduced || look.quiet;
	const springs = useMemo(() => new PocketSprings(), []);
	springs.setCalm(calm);
	const rootRef = useRef<HTMLDivElement>(null);
	const heads = useRef<(HTMLButtonElement | null)[]>([]);
	const drag = useRef<Drag | null>(null);
	/** When the last drag ended: the click it makes must not toggle. */
	const draggedAt = useRef(0);
	const [open, setOpen] = useState<number | null>(null);
	const [dragging, setDragging] = useState<number | null>(null);
	// Pixels per cqw, from the wallet's width.
	const [unit, setUnit] = useState(0);
	const lastUnit = useRef(0);
	// SVG url(#…) references cannot hold the colons of a React id.
	const uid = useId().replace(/[^\w-]/g, "");

	const count = cards.length;
	const pocketTop = topOf(count);
	const sink = OPEN_TOP + CARD_H + 2 - pocketTop;
	/** How far up (px, negative) card `index` travels to come out. */
	const reach = (index: number) => (OPEN_TOP - topOf(index)) * unit;

	useEffect(() => () => springs.stop(), [springs]);

	useEffect(() => {
		const el = rootRef.current;
		if (!el) {
			return;
		}
		const measure = () => setUnit(el.clientWidth / 100);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	// Every change of the open card, or of the width, sets new resting places.
	useEffect(() => {
		const snap = lastUnit.current !== unit;
		lastUnit.current = unit;
		const ys = Array.from({ length: count }, (_, i) => {
			if (open === null) {
				return 0;
			}
			return i === open ? (OPEN_TOP - topOf(i)) * unit : sink * unit;
		});
		springs.aim(ys, open === null ? 0 : sink * unit, snap);
	}, [count, open, sink, springs, unit]);

	const settle = () => {
		const ys = Array.from({ length: count }, (_, i) => {
			if (open === null) {
				return 0;
			}
			return i === open ? reach(i) : sink * unit;
		});
		springs.aim(ys, open === null ? 0 : sink * unit);
	};

	const onPointerDown = (event: PointerEvent<HTMLElement>, index: number) => {
		const fromLink = (event.target as Element).closest("[data-nodrag]");
		if (fromLink || event.button !== 0 || (open !== null && open !== index)) {
			return;
		}
		drag.current = {
			base: springs.offsetOf(index),
			index,
			lastT: event.timeStamp,
			lastY: event.clientY,
			moved: false,
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			vy: 0,
			width: event.currentTarget.offsetWidth || 1,
		};
	};

	const light = (event: PointerEvent<HTMLElement>) => {
		const box = event.currentTarget.getBoundingClientRect();
		const x = ((event.clientX - box.left) / (box.width || 1)) * 100;
		const y = ((event.clientY - box.top) / (box.height || 1)) * 100;
		event.currentTarget.style.setProperty("--gx", `${x.toFixed(1)}%`);
		event.currentTarget.style.setProperty("--gy", `${y.toFixed(1)}%`);
	};

	const onPointerMove = (event: PointerEvent<HTMLElement>, index: number) => {
		light(event);
		const d = drag.current;
		if (!d || d.pointerId !== event.pointerId) {
			if (open === index && !calm) {
				const box = event.currentTarget.getBoundingClientRect();
				const across = (event.clientX - box.left) / (box.width || 1) - 0.5;
				springs.lean(index, across * 4);
			}
			return;
		}
		const dx = event.clientX - d.startX;
		const dy = event.clientY - d.startY;
		if (!d.moved) {
			if (Math.hypot(dx, dy) < 4) {
				return;
			}
			d.moved = true;
			event.currentTarget.setPointerCapture(event.pointerId);
			setDragging(index);
		}
		const dt = event.timeStamp - d.lastT;
		if (dt > 0) {
			d.vy = 0.8 * ((event.clientY - d.lastY) / dt) + 0.2 * d.vy;
		}
		d.lastY = event.clientY;
		d.lastT = event.timeStamp;
		// Past either end the card follows the hand at a third of the speed.
		const low = reach(index);
		const raw = d.base + dy;
		let y = raw;
		if (raw < low) {
			y = low - (low - raw) / 3;
		} else if (raw > 0) {
			y = raw / 3;
		}
		springs.hold(index, y, clamp((dx / d.width) * 20, -MAX_TILT, MAX_TILT));
	};

	const onPointerEnd = (event: PointerEvent<HTMLElement>, cancel = false) => {
		const d = drag.current;
		if (!d || d.pointerId !== event.pointerId) {
			return;
		}
		drag.current = null;
		if (!d.moved) {
			return;
		}
		draggedAt.current = performance.now();
		setDragging(null);
		const next = cancel
			? open
			: landing(d, springs.offsetOf(d.index), reach(d.index), open);
		springs.release(d.vy * 1000);
		if (next === open) {
			settle();
		} else {
			setOpen(next);
		}
	};

	const toggle = (index: number) => {
		setOpen((current) => (current === index ? null : index));
	};

	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === "Escape" && open !== null) {
			// Tuck the card away first; a second Esc may close a popover.
			event.stopPropagation();
			event.nativeEvent.stopImmediatePropagation();
			heads.current[open]?.focus();
			setOpen(null);
			return;
		}
		const at = heads.current.indexOf(event.target as HTMLButtonElement);
		if (at === -1) {
			return;
		}
		const moves: Record<string, number> = {
			ArrowDown: at + 1,
			ArrowLeft: at - 1,
			ArrowRight: at + 1,
			ArrowUp: at - 1,
			End: count - 1,
			Home: 0,
		};
		const to = moves[event.key];
		if (to !== undefined) {
			event.preventDefault();
			heads.current[(to + count) % count]?.focus();
		}
	};

	const stageHeight = pocketTop + CARD_H - STEP + (open === null ? 0 : sink);
	return (
		// biome-ignore lint/a11y/useSemanticElements: a group of cards, not a form; Esc and the arrow keys of the card heads are handled here
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: the keys come from the head buttons inside
		<div
			aria-label={label}
			className={cn("pw", className)}
			data-calm={calm ? "" : undefined}
			data-leather={leather}
			data-open={open === null ? undefined : ""}
			onKeyDown={onKeyDown}
			ref={rootRef}
			role="group"
		>
			<div className="pw-stage" style={{ height: `${stageHeight}cqw` }}>
				{cards.map((card, i) => {
					const isOpen = open === i;
					const bodyId = `${uid}-${card.id}`;
					return (
						<div
							className="pw-card"
							data-dragging={dragging === i ? "" : undefined}
							data-open={isOpen ? "" : undefined}
							key={card.id}
							onClickCapture={(event) => {
								if (performance.now() - draggedAt.current < 400) {
									draggedAt.current = 0;
									event.preventDefault();
									event.stopPropagation();
								}
							}}
							onPointerCancel={(event) => onPointerEnd(event, true)}
							onPointerDown={(event) => onPointerDown(event, i)}
							onPointerLeave={() => springs.lean(i, 0)}
							onPointerMove={(event) => onPointerMove(event, i)}
							onPointerUp={(event) => onPointerEnd(event)}
							ref={(el) => springs.card(i, el)}
							style={
								{
									"--c": card.color,
									top: `${topOf(i)}cqw`,
									zIndex: isOpen ? 50 : i + 1,
								} as CSSProperties
							}
						>
							<button
								aria-controls={bodyId}
								aria-expanded={isOpen}
								aria-label={`${isOpen ? "Tuck away" : "Pull out"} ${card.summary}`}
								className="pw-head"
								onClick={() => toggle(i)}
								ref={(el) => {
									heads.current[i] = el;
								}}
								type="button"
							>
								{card.head}
							</button>
							<div className="pw-body" id={bodyId} inert={!isOpen}>
								{card.body}
							</div>
						</div>
					);
				})}
				<div
					className="pw-pocket"
					ref={(el) => springs.pocketEl(el)}
					style={{ height: `${CARD_H - STEP}cqw`, top: `${pocketTop}cqw` }}
				>
					<Pocket id={uid} />
					{stamp ? (
						<span aria-hidden="true" className="pw-stamp">
							{stamp}
						</span>
					) : null}
				</div>
			</div>
		</div>
	);
}

// The pocket's outline and its stitch, in a 100 × 54 box (the pocket is
// 100cqw wide and CARD_H - STEP = 54cqw tall), with the thumb notch on top.
const EDGE =
	"M6 0H35.2C39.6 0 41 1.6 42.6 4.2C44.2 6.9 46.6 8.2 50 8.2C53.4 8.2 55.8 6.9 57.4 4.2C59 1.6 60.4 0 64.8 0H94Q100 0 100 6V48Q100 54 94 54H6Q0 54 0 48V6Q0 0 6 0Z";
const STITCH =
	"M7.4 2.3H34.8C38.4 2.3 39.6 3.7 41 6C42.9 9.2 45.9 10.5 50 10.5C54.1 10.5 57.1 9.2 59 6C60.4 3.7 61.6 2.3 65.2 2.3H92.6Q97.7 2.3 97.7 7.4V46.6Q97.7 51.7 92.6 51.7H7.4Q2.3 51.7 2.3 46.6V7.4Q2.3 2.3 7.4 2.3Z";

function Pocket({ id }: { id: string }) {
	const fill = `${id}-fill`;
	const grain = `${id}-grain`;
	const shape = `${id}-shape`;
	return (
		<svg
			aria-hidden="true"
			className="pw-leather"
			preserveAspectRatio="none"
			viewBox="0 0 100 54"
		>
			<defs>
				<linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" style={{ stopColor: "var(--l1)" }} />
					<stop offset="1" style={{ stopColor: "var(--l2)" }} />
				</linearGradient>
				<filter height="100%" id={grain} width="100%" x="0" y="0">
					<feTurbulence
						baseFrequency="2.6 2.6"
						numOctaves="2"
						seed="7"
						type="fractalNoise"
					/>
					<feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0" />
				</filter>
				<clipPath id={shape}>
					<path d={EDGE} />
				</clipPath>
			</defs>
			<path d={EDGE} fill={`url(#${fill})`} />
			<g clipPath={`url(#${shape})`}>
				<rect
					className="pw-grain"
					filter={`url(#${grain})`}
					height="54"
					width="100"
				/>
			</g>
			<path className="pw-edge" d={EDGE} fill="none" />
			<path className="pw-stitch-shadow" d={STITCH} fill="none" />
			<path className="pw-stitch" d={STITCH} fill="none" />
		</svg>
	);
}
