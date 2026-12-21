// The fireplace room of the advent calendar (./scene.tsx), part one: the
// walls, the floor and the rug, the window onto a snowy night with snow
// falling past it, the curtains, a small painting, and a lit garland along
// the top of the wall. SVG children, no hooks; what moves is in ./advent.css.
import type { CSSProperties } from "react";

import { round1, seededRandom, XMAS } from "../shared/season";
import { SCENE } from "./cabin-layout";

const { width: W, height: H, floor: F } = SCENE;

export const BULBS = ["#ffd166", "#ff7a5c", "#8be0a4", "#7cc4ff", "#ffb4e1"];

/** Gradients and patterns the room uses (ids start with `rm-`). */
export function RoomDefs() {
	return (
		<>
			<pattern
				height="44"
				id="rm-paper"
				patternUnits="userSpaceOnUse"
				width="44"
			>
				<rect fill="#4a2127" height="44" width="44" />
				<rect fill="#53262c" height="44" width="14" x="15" />
				<path d="M22 8 l4 6 l-4 6 l-4 -6 Z" fill="#6b3a35" opacity="0.6" />
				<circle cx="0" cy="33" fill="#6b3a35" opacity="0.45" r="2" />
				<circle cx="44" cy="33" fill="#6b3a35" opacity="0.45" r="2" />
			</pattern>
			<linearGradient id="rm-sky" x1="0" x2="0" y1="0" y2="1">
				<stop offset="0" stopColor="#0a1530" />
				<stop offset="1" stopColor="#24407a" />
			</linearGradient>
			<radialGradient id="rm-frost" r="0.7">
				<stop offset="0" stopColor="#fff" stopOpacity="0.75" />
				<stop offset="1" stopColor="#fff" stopOpacity="0" />
			</radialGradient>
			<radialGradient cx="0.5" cy="0.72" id="rm-firelight" r="0.62">
				<stop offset="0" stopColor="#ffb054" stopOpacity="0.34" />
				<stop offset="0.55" stopColor="#ff9a3c" stopOpacity="0.1" />
				<stop offset="1" stopColor="#ff9a3c" stopOpacity="0" />
			</radialGradient>
			<radialGradient id="rm-vignette" r="0.75">
				<stop offset="0.55" stopColor="#0b0505" stopOpacity="0" />
				<stop offset="1" stopColor="#0b0505" stopOpacity="0.62" />
			</radialGradient>
			<radialGradient id="rm-warm">
				<stop offset="0" stopColor={XMAS.warm} stopOpacity="0.85" />
				<stop offset="0.4" stopColor={XMAS.warmDeep} stopOpacity="0.35" />
				<stop offset="1" stopColor={XMAS.warmDeep} stopOpacity="0" />
			</radialGradient>
			<clipPath id="rm-glass">
				<rect height="244" width="206" x="86" y="86" />
			</clipPath>
		</>
	);
}

/** Wallpaper, the wood panelling under it, the floorboards and the rug. */
export function Walls() {
	const rows = [470, 484, 500, 520, 544, 573, 606, 640];
	const random = seededRandom(17);
	return (
		<>
			<rect fill="url(#rm-paper)" height={F} width={W} />
			<rect fill="#3a2016" height="82" width={W} y="388" />
			{Array.from({ length: 10 }, (_, i) => (
				<rect
					fill="#331b12"
					height="52"
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed panels
					key={i}
					rx="3"
					width="96"
					x={i * 124 + 14}
					y="402"
				/>
			))}
			<rect fill="#55311f" height="10" width={W} y="380" />
			<rect fill="#fff" height="1.5" opacity="0.12" width={W} y="380" />
			<rect fill="#24130c" height="10" width={W} y="462" />
			<rect fill="#5a3721" height={H - F} width={W} y={F} />
			{rows.slice(0, -1).map((y, i) => {
				const next = rows[i + 1] ?? H;
				const plank = 150 + i * 30;
				const shift = random() * plank;
				return (
					<g key={y}>
						<rect
							fill={i % 2 ? "#61402a" : "#55341f"}
							height={next - y}
							width={W}
							y={y}
						/>
						<rect fill="#2c180d" height="1.4" opacity="0.7" width={W} y={y} />
						{Array.from({ length: Math.ceil(W / plank) + 1 }, (_, k) => (
							<rect
								fill="#2c180d"
								height={next - y}
								// biome-ignore lint/suspicious/noArrayIndexKey: fixed seams
								key={k}
								opacity="0.55"
								width="1.4"
								x={round1(k * plank - shift)}
								y={y}
							/>
						))}
					</g>
				);
			})}
			<ellipse cx="560" cy="596" fill="#5e161b" rx="340" ry="50" />
			<ellipse cx="560" cy="594" fill="#7f2226" rx="326" ry="44" />
			<ellipse
				cx="560"
				cy="594"
				fill="none"
				opacity="0.8"
				rx="300"
				ry="38"
				stroke="#d9a441"
				strokeDasharray="10 7"
				strokeWidth="3"
			/>
			<ellipse cx="560" cy="594" fill="#8f2d2c" rx="270" ry="31" />
			<ellipse
				cx="560"
				cy="594"
				fill="none"
				opacity="0.5"
				rx="200"
				ry="21"
				stroke="#e7c27a"
				strokeWidth="2"
			/>
		</>
	);
}

/** Snowflakes falling past the window, each on its own loop. */
function Snowfall() {
	const random = seededRandom(23);
	return (
		<g clipPath="url(#rm-glass)">
			{Array.from({ length: 34 }, (_, i) => {
				const r = round1(0.9 + random() * 1.9);
				return (
					<circle
						className="rm-flake"
						cx={round1(80 + random() * 210)}
						cy={round1(70 + random() * 14)}
						fill="#fff"
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed flakes
						key={i}
						opacity={round1(0.55 + random() * 0.45)}
						r={r}
						style={
							{
								"--fy": `${Math.round(random() * 240)}px`,
								animationDelay: `${round1(-random() * 12)}s`,
								animationDuration: `${round1(6 + (3 - r) * 2.4 + random() * 3)}s`,
							} as CSSProperties
						}
					/>
				);
			})}
		</g>
	);
}

/** The window: a snowy night outside, frost in the corners, the sill. */
export function RoomWindow() {
	const random = seededRandom(9);
	return (
		<>
			<rect fill="#d9c7a6" height="272" rx="4" width="238" x="70" y="72" />
			<rect fill="url(#rm-sky)" height="244" width="206" x="86" y="86" />
			<g clipPath="url(#rm-glass)">
				{Array.from({ length: 18 }, (_, i) => (
					<circle
						cx={round1(88 + random() * 200)}
						cy={round1(90 + random() * 120)}
						fill="#dbe6ff"
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed stars
						key={i}
						opacity={round1(0.4 + random() * 0.5)}
						r={round1(0.6 + random() * 0.9)}
					/>
				))}
				<circle cx="246" cy="126" fill={XMAS.moon} r="15" />
				<circle cx="252" cy="121" fill="url(#rm-sky)" opacity="0.5" r="13" />
				<path
					d="M86 268 C130 240 170 250 210 236 C246 224 272 238 292 232 V330 H86 Z"
					fill="#1b2f5c"
				/>
				<path
					d="M110 262 l14 -40 l14 40 Z M150 254 l18 -52 l18 52 Z M232 246 l12 -34 l12 34 Z"
					fill="#132447"
				/>
				<path
					d="M86 296 C140 280 200 292 292 276 V330 H86 Z"
					fill={XMAS.snow}
				/>
				<path
					d="M86 312 C150 302 220 312 292 300 V330 H86 Z"
					fill={XMAS.snowShade}
				/>
				<rect
					fill="#ffd166"
					height="8"
					opacity="0.9"
					width="6"
					x="196"
					y="276"
				/>
				<Snowfall />
			</g>
			<rect fill="#d9c7a6" height="244" width="7" x="185.5" y="86" />
			<rect fill="#d9c7a6" height="7" width="206" x="86" y="196" />
			{[
				[92, 92],
				[286, 92],
				[92, 324],
				[286, 324],
			].map(([cx, cy]) => (
				<ellipse
					cx={cx}
					cy={cy}
					fill="url(#rm-frost)"
					key={`${cx}:${cy}`}
					rx="42"
					ry="34"
				/>
			))}
			<rect fill="#000" height="6" opacity="0.25" width="262" x="58" y="356" />
			<rect fill="#e9dcc0" height="12" rx="2" width="262" x="58" y="344" />
			<rect fill="#f6ecd6" height="3" width="262" x="58" y="344" />
		</>
	);
}

/** Velvet curtains on a rod, tied back either side of the window. */
export function Curtains() {
	const drape = (flip: boolean) => {
		const sx = flip ? -1 : 1;
		const ox = flip ? 378 : 0;
		const x = (v: number) => round1(ox + sx * v);
		return (
			<g key={flip ? "r" : "l"}>
				<path
					d={`M ${x(30)} 58 H ${x(112)} C ${x(104)} 150 ${x(84)} 220 ${x(70)} 252 C ${x(84)} 300 ${x(104)} 360 ${x(110)} 412 H ${x(24)} C ${x(30)} 330 ${x(44)} 280 ${x(54)} 252 C ${x(40)} 200 ${x(32)} 130 ${x(30)} 58 Z`}
					fill="#1f4c37"
				/>
				<path
					d={`M ${x(56)} 60 C ${x(58)} 140 ${x(62)} 210 ${x(62)} 252 C ${x(62)} 300 ${x(58)} 360 ${x(54)} 410 M ${x(86)} 60 C ${x(80)} 150 ${x(72)} 220 ${x(66)} 252 C ${x(76)} 300 ${x(84)} 360 ${x(88)} 410`}
					fill="none"
					opacity="0.35"
					stroke="#0e2a1d"
					strokeWidth="5"
				/>
				<path
					d={`M ${x(42)} 60 C ${x(44)} 140 ${x(50)} 210 ${x(56)} 252`}
					fill="none"
					opacity="0.18"
					stroke="#fff"
					strokeWidth="3"
				/>
				<rect
					fill="#d9a441"
					height="9"
					rx="3"
					width="38"
					x={flip ? x(80) : x(42)}
					y="247"
				/>
			</g>
		);
	};
	return (
		<>
			{drape(false)}
			{drape(true)}
			<rect fill="#3b2617" height="7" rx="3.5" width="370" x="4" y="52" />
			<circle cx="8" cy="55.5" fill="#d9a441" r="7" />
			<circle cx="370" cy="55.5" fill="#d9a441" r="7" />
		</>
	);
}

/** A small framed painting between the window and the fireplace. */
export function Painting() {
	return (
		<>
			<rect fill="#000" height="86" opacity="0.3" width="70" x="326" y="116" />
			<rect fill="#b8893c" height="86" rx="2" width="70" x="322" y="112" />
			<rect fill="#1b3160" height="70" width="54" x="330" y="120" />
			<path
				d="M330 172 l16 -26 l12 16 l10 -12 l16 22 V190 H330 Z"
				fill="#e9eef8"
			/>
			<path d="M330 180 C346 174 366 178 384 172 V190 H330 Z" fill="#c9d6ea" />
			<rect fill="#5a2f22" height="9" width="10" x="350" y="174" />
			<rect fill="#ffd166" height="3" width="3" x="353.5" y="177" />
		</>
	);
}

/** A lit garland swagged along the top of the wall. */
export function CeilingGarland() {
	const swags = 6;
	const span = W / swags;
	return (
		<g>
			{Array.from({ length: swags }, (_, i) => {
				const x0 = i * span;
				const path = `M ${x0} 6 Q ${x0 + span / 2} 46 ${x0 + span} 6`;
				return (
					<g key={x0}>
						<path d={path} fill="none" stroke="#173f2b" strokeWidth="11" />
						<path
							d={path}
							fill="none"
							opacity="0.7"
							stroke="#2a6a47"
							strokeDasharray="3 5"
							strokeWidth="7"
						/>
						{[0.14, 0.3, 0.5, 0.7, 0.86].map((t, k) => {
							const bx = x0 + span * t;
							const by = 6 + 80 * t * (1 - t) + 5;
							return (
								<circle
									className="rm-bulb"
									cx={round1(bx)}
									cy={round1(by)}
									fill={BULBS[(i + k) % BULBS.length]}
									key={t}
									r="3.6"
									style={{
										animationDelay: `${round1(((i * 5 + k) % 7) * 0.37)}s`,
									}}
								/>
							);
						})}
					</g>
				);
			})}
		</g>
	);
}

/** The firelight over the room, and the darker corners. */
export function RoomLight() {
	return (
		<>
			<rect
				className="rm-firelight"
				fill="url(#rm-firelight)"
				height={H}
				width={W}
			/>
			<rect
				fill="url(#rm-vignette)"
				height={H}
				pointerEvents="none"
				width={W}
			/>
		</>
	);
}
