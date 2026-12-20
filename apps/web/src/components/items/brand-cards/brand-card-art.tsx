import { type ReactNode, useId } from "react";

import {
	ACCENT_2026,
	Bevel,
	BRUSH,
	CARD_H,
	CARD_W,
	FONT,
	Foil,
	ICE_FOIL,
	INK,
	LiveLayers,
	MATERIALS,
	Mark,
	PERFORATION,
	RADIUS,
	ROSETTE,
	STUB_X,
	TICKET_PATH,
	TITAN_BLUE,
} from "./parts";
import type { BrandCardSpec, BrandMaterial } from "./spec";
import { valueLabel } from "./spec";

/**
 * The faces of titan.tf's own cards, drawn as one SVG each so the same art
 * serves the shop tile, the inspect dialog, the reveal and the still PNG and
 * SVG exports (public/art/brand-cards). Motion (tilt, sheen, foil drift)
 * lives in brand-card.tsx and brand-cards.css, never in here.
 *
 * Gift cards are bank-card shaped (1000 x 630), one material per value: a
 * guilloche rosette under enamel, brushed lines under metal. The Titan+
 * Access Pass is the same card cut as a ticket, in Titan's night blue with
 * its days and plus stamped in ice foil from the same blue, so it never
 * reads as a gift card.
 */

function GiftFace({
	material,
	value,
	id,
	live,
}: {
	material: BrandMaterial;
	value: number | null;
	id: string;
	live: boolean;
}) {
	const m = MATERIALS[material];
	const card = <rect height={CARD_H} rx={RADIUS} width={CARD_W} x="0" y="0" />;
	const ink = m.leaf ? `url(#${id}-leaf)` : m.ink;
	return (
		<>
			<defs>
				<linearGradient id={`${id}-face`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor={m.stops[0]} />
					<stop offset="0.5" stopColor={m.stops[1]} />
					<stop offset="1" stopColor={m.stops[2]} />
				</linearGradient>
				<linearGradient id={`${id}-leaf`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor="#FFF0BF" />
					<stop offset="0.45" stopColor="#E9BE5C" />
					<stop offset="1" stopColor="#B4842C" />
				</linearGradient>
				<linearGradient id={`${id}-holo`} x1="0" x2="1" y1="0.2" y2="0.8">
					<stop offset="0" stopColor={ACCENT_2026[0]} />
					<stop offset="0.5" stopColor={ACCENT_2026[4]} />
					<stop offset="1" stopColor={ACCENT_2026[5]} />
				</linearGradient>
				<clipPath id={`${id}-clip`}>{card}</clipPath>
				<pattern
					height="66"
					id={`${id}-brush`}
					patternUnits="userSpaceOnUse"
					width={CARD_W}
				>
					{BRUSH.map((line) => (
						<rect
							fill={m.ink}
							height="1.2"
							key={line.y}
							opacity={line.o * 0.22}
							width={CARD_W}
							y={line.y}
						/>
					))}
				</pattern>
			</defs>
			<rect
				fill={`url(#${id}-face)`}
				height={CARD_H}
				rx={RADIUS}
				width={CARD_W}
			/>
			<g clipPath={`url(#${id}-clip)`}>
				{material === "holo" && !live ? (
					<rect
						fill={`url(#${id}-holo)`}
						height={CARD_H}
						opacity="0.5"
						width={CARD_W}
					/>
				) : null}
				{/* Live, the foil drifts under the print, so the value stays readable. */}
				{material === "holo" && live ? (
					<Foil at={0} clip={`${id}-clip`} id={id} live opacity={0.5} />
				) : null}
				{m.texture === "brushed" ? (
					<rect fill={`url(#${id}-brush)`} height={CARD_H} width={CARD_W} />
				) : (
					<g
						fill="none"
						opacity={material === "holo" ? 0.3 : 0.2}
						stroke={m.ink}
						strokeWidth="1.6"
					>
						{ROSETTE.map((d) => (
							<path d={d} key={d} />
						))}
					</g>
				)}
				{/* The mark, larger than the card, cut off at its right edge. */}
				<Mark
					color={m.ink}
					height={900}
					opacity={material === "holo" ? 0.16 : 0.11}
					x={590}
					y={-150}
				/>
			</g>
			<Mark
				color={ink}
				cut="tiny"
				height={96}
				maskId={m.leaf ? `${id}-lockup` : undefined}
				x={66}
				y={58}
			/>
			<text
				fill={ink}
				fontFamily={FONT}
				fontSize="60"
				fontStretch="120%"
				fontWeight="800"
				x="150"
				y="128"
			>
				TITAN
			</text>
			<text
				fill={ink}
				fontFamily={FONT}
				fontSize="30"
				fontWeight="700"
				letterSpacing="7"
				opacity="0.82"
				x="70"
				y="560"
			>
				GIFT CARD
			</text>
			{/* The value; a card with no fixed value (the digital card) shows the sign. */}
			<text
				fill={ink}
				fontFamily={FONT}
				fontSize={value !== null && value >= 1000 ? 168 : 196}
				fontStretch="112%"
				fontWeight="800"
				letterSpacing="-4"
				textAnchor="end"
				x="934"
				y="566"
			>
				{value === null ? "$" : valueLabel(value)}
			</text>
			{live ? (
				<LiveLayers
					glint={m.texture === "brushed" || material === "holo"}
					id={id}
					shape={card}
				/>
			) : null}
			<Bevel id={id} shape={card} />
		</>
	);
}

/**
 * The pass's layout: the lockup (mark over TITAN+ over ACCESS PASS) on the
 * left, the days centred on the stub, the wordmark and the days on one
 * baseline and the two labels on another.
 */
const STUB_MID = (STUB_X + CARD_W) / 2;
const LOCKUP_X = 70;
const MARK_TOP = 170;
const MARK_H = 120;
const BASE = 401;
const LABEL_BASE = 459;
const WORD_SIZE = 112;
const DAYS_SIZE = 220;

function PlusFace({ id, live }: { id: string; live: boolean }) {
	const ticket = <path d={TICKET_PATH} />;
	return (
		<>
			<defs>
				<linearGradient id={`${id}-face`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor="#1A7FAE" />
					<stop offset="0.46" stopColor="#0B3350" />
					<stop offset="1" stopColor="#040910" />
				</linearGradient>
				{/* Light from above on the stamped foil, shade at its foot. */}
				<linearGradient
					gradientUnits="userSpaceOnUse"
					id={`${id}-lustre`}
					x1="0"
					x2="0"
					y1={BASE - 165}
					y2={BASE}
				>
					<stop offset="0" stopColor="#fff" stopOpacity="0.5" />
					<stop offset="0.5" stopColor="#fff" stopOpacity="0" />
					<stop offset="1" stopColor="#000" stopOpacity="0.22" />
				</linearGradient>
				<radialGradient
					cx={STUB_MID}
					cy={BASE - 90}
					gradientUnits="userSpaceOnUse"
					id={`${id}-glow`}
					r="380"
				>
					<stop offset="0" stopColor={TITAN_BLUE} stopOpacity="0.28" />
					<stop offset="1" stopColor={TITAN_BLUE} stopOpacity="0" />
				</radialGradient>
				<clipPath id={`${id}-clip`}>{ticket}</clipPath>
				{/* The engraving stays on the stub, behind the days. */}
				<clipPath id={`${id}-stub`}>
					<rect height={CARD_H} width={CARD_W - STUB_X} x={STUB_X} />
				</clipPath>
				{/* What the foil shows through: the days and the plus of TITAN+. */}
				<clipPath id={`${id}-stamp`}>
					<text
						fontFamily={FONT}
						fontSize={DAYS_SIZE}
						fontStretch="112%"
						fontWeight="800"
						letterSpacing="-5"
						textAnchor="middle"
						x={STUB_MID}
						y={BASE}
					>
						31
					</text>
					<text
						fontFamily={FONT}
						fontSize={WORD_SIZE}
						fontStretch="120%"
						fontWeight="800"
						x={LOCKUP_X - 4}
						y={BASE}
					>
						<tspan visibility="hidden">TITAN</tspan>+
					</text>
				</clipPath>
			</defs>
			<path d={TICKET_PATH} fill={`url(#${id}-face)`} />
			<g clipPath={`url(#${id}-clip)`}>
				{/* The stub is the same stock, a shade lighter past the tear line. */}
				<rect
					fill="#FFFFFF"
					height={CARD_H}
					opacity="0.04"
					width={CARD_W - STUB_X}
					x={STUB_X}
				/>
				<rect fill={`url(#${id}-glow)`} height={CARD_H} width={CARD_W} />
				<g
					clipPath={`url(#${id}-stub)`}
					fill="none"
					opacity="0.13"
					stroke={TITAN_BLUE}
					strokeWidth="1.4"
				>
					{ROSETTE.map((d) => (
						<path
							d={d}
							key={d}
							transform={`translate(${STUB_MID - 770} 15)`}
						/>
					))}
				</g>
				{PERFORATION.map((y) => (
					<g key={y}>
						<circle
							cx={STUB_X}
							cy={y + 1.5}
							fill="#FFFFFF"
							opacity="0.14"
							r="5"
						/>
						<circle cx={STUB_X} cy={y} fill="#03060A" opacity="0.85" r="5" />
					</g>
				))}
			</g>
			<Mark
				color="#FFFFFF"
				cut="tiny"
				height={MARK_H}
				x={LOCKUP_X}
				y={MARK_TOP}
			/>
			<text
				fill="#FFFFFF"
				fontFamily={FONT}
				fontSize={WORD_SIZE}
				fontStretch="120%"
				fontWeight="800"
				x={LOCKUP_X - 4}
				y={BASE}
			>
				TITAN
			</text>
			<text
				fill="#D9F7FF"
				fontFamily={FONT}
				fontSize="30"
				fontWeight="700"
				letterSpacing="9"
				opacity="0.85"
				x={LOCKUP_X}
				y={LABEL_BASE}
			>
				ACCESS PASS
			</text>
			<text
				fill="#D9F7FF"
				fontFamily={FONT}
				fontSize="30"
				fontWeight="700"
				letterSpacing="9"
				opacity="0.85"
				textAnchor="middle"
				x={STUB_MID + 4}
				y={LABEL_BASE}
			>
				DAYS
			</text>
			{/* The days, pressed into the stock, then the foil and its lustre. */}
			<text
				fill="#02050A"
				fontFamily={FONT}
				fontSize={DAYS_SIZE}
				fontStretch="112%"
				fontWeight="800"
				letterSpacing="-5"
				opacity="0.55"
				textAnchor="middle"
				x={STUB_MID}
				y={BASE + 6}
			>
				31
			</text>
			<Foil at={0} clip={`${id}-stamp`} colors={ICE_FOIL} id={id} live={live} />
			<rect
				clipPath={`url(#${id}-stamp)`}
				fill={`url(#${id}-lustre)`}
				height={CARD_H}
				width={CARD_W}
			/>
			{live ? <LiveLayers glint id={id} shape={ticket} /> : null}
			<Bevel id={id} shape={ticket} />
		</>
	);
}

/** The back every card shares: the mark on Titan blue stock. */
function BackFace({ id }: { id: string }) {
	const card = <rect height={CARD_H} rx={RADIUS} width={CARD_W} />;
	return (
		<>
			<defs>
				<linearGradient id={`${id}-face`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor="#22384C" />
					<stop offset="0.55" stopColor={INK} />
					<stop offset="1" stopColor="#05080C" />
				</linearGradient>
				<clipPath id={`${id}-clip`}>{card}</clipPath>
			</defs>
			<rect
				fill={`url(#${id}-face)`}
				height={CARD_H}
				rx={RADIUS}
				width={CARD_W}
			/>
			<g clipPath={`url(#${id}-clip)`}>
				<g fill="none" opacity="0.16" stroke={TITAN_BLUE} strokeWidth="1.6">
					{ROSETTE.map((d) => (
						<path d={d} key={d} transform="translate(-270 15)" />
					))}
				</g>
			</g>
			<Mark color={TITAN_BLUE} cut="small" height={360} x={368} y={135} />
			<Bevel id={id} shape={card} />
		</>
	);
}

/**
 * One card face as a standalone SVG sized by its container. `label` names
 * it for screen readers; pass none where the element around it is labelled.
 */
export function BrandCardArt({
	spec,
	label,
	face = "front",
	className,
	live = false,
}: {
	spec: BrandCardSpec;
	label?: string;
	face?: "front" | "back";
	className?: string;
	/** Adds the sheen, glint and foil layers that brand-cards.css moves. */
	live?: boolean;
}) {
	const id = `bc${useId().replaceAll(":", "")}`;
	let body: ReactNode;
	if (face === "back") {
		body = <BackFace id={id} />;
	} else if (spec.kind === "plus") {
		body = <PlusFace id={id} live={live} />;
	} else {
		body = (
			<GiftFace
				id={id}
				live={live}
				material={spec.material}
				value={spec.value}
			/>
		);
	}
	return (
		<svg
			aria-hidden={label ? undefined : true}
			aria-label={label}
			className={className}
			role={label ? "img" : undefined}
			viewBox={`0 0 ${CARD_W} ${CARD_H}`}
			xmlns="http://www.w3.org/2000/svg"
		>
			{body}
		</svg>
	);
}
