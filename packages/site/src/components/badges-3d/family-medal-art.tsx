"use client";

import { cn } from "@hype/ui/lib/utils";
import { useId } from "react";

import { badgeNumberSize } from "@/components/badges-3d/badge-keys";
import { type KitMedal, kitMedal } from "@/components/badges-3d/medal-kit";
import {
	KIT_CX,
	KIT_CY,
	KIT_FIELD_R,
	KIT_GEMS,
	KIT_LEAVES,
	KIT_METALS,
	KIT_RING_R,
	type KitPart,
} from "@/components/badges-3d/medal-kit-shapes";

/*
 * The family medals of titan#769 in 2D, drawn from the same kit as their 3D
 * models (medal-kit.ts): the 3D fallback and the small sizes. Laid out like
 * the legacy medal (brand/legacy-medal.tsx): a striped ribbon into a clasp,
 * a struck rim, an enamel field with a fine ring, the emblem, and a shine
 * across the face now and then. The same in light and dark.
 */

const FONT = "var(--font-display), system-ui, sans-serif";

/** The ribbon tapers from 34 wide at the top to 26 at the clasp. */
const TOP = [15, 49] as const;
const FOOT = [19, 45] as const;
const RIBBON_FOOT = 36;

/** A stripe across the ribbon, from share `a` to share `b` of its width. */
function stripe(a: number, b: number): string {
	const at = (edge: readonly [number, number], s: number) =>
		(edge[0] + (edge[1] - edge[0]) * s).toFixed(2);
	return `M${at(TOP, a)} 0H${at(TOP, b)}L${at(FOOT, b)} ${RIBBON_FOOT}H${at(FOOT, a)}Z`;
}

/** Snow settled along the clasp's top edge. */
const SNOW_CAP =
	"M15 33.2C15 30.6 17.6 29.8 19.6 30.6C21 28.9 24 29 25.2 30.4C26.9 29 29.6 29.3 30.8 30.6C32.4 28.8 35.6 29 36.8 30.5C38.4 29.2 41.1 29.4 42.2 30.8C44.4 29.6 47.6 30.2 49 32.6V33.4H15Z";

function Ribbon({ medal }: { medal: KitMedal }) {
	let from = 0;
	const bands = medal.ribbon.map(([colour, share], i) => {
		const to = i === medal.ribbon.length - 1 ? 1 : from + share;
		const d = stripe(from, to);
		from = to;
		return <path d={d} fill={colour} key={d} />;
	});
	return (
		<>
			{bands}
			{/* The fold: the right half in shade, as on the legacy ribbon. */}
			<path d="M32 0H49L45 36H32Z" fill="black" opacity={0.16} />
		</>
	);
}

function Laurel({ fill }: { fill: string }) {
	const side = KIT_LEAVES.map((leaf) => (
		<ellipse
			cx={leaf.x}
			cy={leaf.y}
			fill={fill}
			key={leaf.deg}
			rx={1.1}
			ry={2.6}
			transform={`rotate(${leaf.deg} ${leaf.x} ${leaf.y})`}
		/>
	));
	return (
		<>
			<g>{side}</g>
			<g transform={`translate(${KIT_CX * 2} 0) scale(-1 1)`}>{side}</g>
		</>
	);
}

function Part({
	part,
	metal,
	wire,
}: {
	part: KitPart;
	metal: string;
	wire: string;
}) {
	const paint = part.paint === "metal" ? metal : part.paint;
	if (part.stroke) {
		return (
			<path
				d={part.d}
				fill="none"
				stroke={paint}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth={part.stroke}
			/>
		);
	}
	return (
		<path
			d={part.d}
			fill={paint}
			fillRule={part.evenodd ? "evenodd" : undefined}
			// Enamel sits in a fine metal wire; struck metal gets a shadow line.
			stroke={part.paint === "metal" ? "black" : wire}
			strokeOpacity={part.paint === "metal" ? 0.25 : 1}
			strokeWidth={part.paint === "metal" ? 0.35 : 0.45}
		/>
	);
}

export interface FamilyMedalArtProps {
	className?: string;
	/** Its key (contributor:3, years:5, smissmas:12...). */
	medalKey: string;
	/** The number the medal carries (years served, the event's year). */
	number?: number | string | null;
	/** Height in px. */
	size?: number;
}

/** One family medal in 2D, or nothing for a key the kit doesn't have. */
export function FamilyMedalArt({
	className,
	medalKey,
	number,
	size = 48,
}: FamilyMedalArtProps) {
	const id = `fm${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
	const medal = kitMedal(medalKey);
	if (!medal) {
		return null;
	}
	const [shine, light, dark] = KIT_METALS[medal.metal];
	const metal = `url(#${id}-m)`;
	const shown =
		number === null || number === undefined || !medal.number
			? null
			: String(number);
	const label = shown ? `${medal.name}, ${shown}` : medal.name;
	return (
		<svg
			aria-label={label}
			className={cn(
				"inline-block shrink-0 overflow-visible drop-shadow-[0_1px_1.5px_rgb(0_0_0/0.3)]",
				className
			)}
			height={size}
			role="img"
			viewBox="0 0 64 84"
			width={(size * 64) / 84}
			xmlns="http://www.w3.org/2000/svg"
		>
			<title>{label}</title>
			<defs>
				<linearGradient id={`${id}-m`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor={shine} />
					<stop offset=".45" stopColor={light} />
					<stop offset="1" stopColor={dark} />
				</linearGradient>
				<radialGradient cx=".5" cy=".3" id={`${id}-e`} r=".8">
					<stop offset="0" stopColor={medal.enamel[0]} />
					<stop offset="1" stopColor={medal.enamel[1]} />
				</radialGradient>
				<linearGradient id={`${id}-g`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor="oklch(0.98 0.03 200)" />
					<stop offset=".35" stopColor="oklch(0.9 0.08 320)" />
					<stop offset=".7" stopColor="oklch(0.92 0.08 150)" />
					<stop offset="1" stopColor="oklch(0.85 0.1 250)" />
				</linearGradient>
				<linearGradient id={`${id}-s`} x1="0" x2="1" y1="0" y2="0">
					<stop offset="0" stopColor="white" stopOpacity={0} />
					<stop offset=".5" stopColor="white" stopOpacity={0.55} />
					<stop offset="1" stopColor="white" stopOpacity={0} />
				</linearGradient>
				<clipPath id={`${id}-c`}>
					<path d={medal.rim} />
				</clipPath>
			</defs>

			<Ribbon medal={medal} />

			{/* Clasp and the tab the medal hangs from */}
			<rect fill={metal} height={8} rx={2} width={34} x={15} y={31} />
			<rect fill={dark} height={3} width={4} x={30} y={39} />
			{medal.snow ? <path d={SNOW_CAP} fill="oklch(0.97 0.01 240)" /> : null}

			{/* Medal */}
			<path d={medal.rim} fill={metal} />
			<circle cx={KIT_CX} cy={KIT_CY} fill={`url(#${id}-e)`} r={KIT_FIELD_R} />
			<circle
				cx={KIT_CX}
				cy={KIT_CY}
				fill="none"
				r={KIT_RING_R}
				stroke={light}
				strokeOpacity={0.55}
				strokeWidth={0.7}
			/>
			{medal.laurel ? <Laurel fill={light} /> : null}
			{medal.emblem.map((part) => (
				<Part
					key={`${part.paint}${part.d.slice(0, 24)}`}
					metal={metal}
					part={part}
					wire={light}
				/>
			))}
			{medal.text ? (
				<text
					fill={shine}
					fontFamily={FONT}
					fontSize={medal.text.size}
					fontWeight={800}
					letterSpacing={medal.text.spacing ?? 0}
					textAnchor="middle"
					x={KIT_CX}
					y={medal.text.y}
				>
					{medal.text.value}
				</text>
			) : null}
			{shown && medal.number ? (
				<text
					fill="white"
					fontFamily={FONT}
					fontSize={badgeNumberSize(shown) * medal.number.scale}
					fontWeight={800}
					letterSpacing={-0.3 * medal.number.scale}
					paintOrder="stroke"
					stroke="rgb(0 0 0 / 0.55)"
					strokeLinejoin="round"
					strokeWidth={2.4 * medal.number.scale}
					textAnchor="middle"
					x={medal.number.x}
					y={medal.number.y}
				>
					{shown}
				</text>
			) : null}
			{medal.gems
				? KIT_GEMS.map(([x, y]) => (
						<circle
							cx={x}
							cy={y}
							fill={`url(#${id}-g)`}
							key={`${x}-${y}`}
							r={1.5}
							stroke={light}
							strokeWidth={0.4}
						/>
					))
				: null}

			{/* Shine (level-badges.css, off with reduced motion) */}
			<g clipPath={`url(#${id}-c)`}>
				<rect
					className="legacy-medal-shine"
					fill={`url(#${id}-s)`}
					height={48}
					width={14}
					x={10}
					y={36}
				/>
			</g>
		</svg>
	);
}
