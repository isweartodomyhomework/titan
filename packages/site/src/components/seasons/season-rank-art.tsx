import type { ReactNode } from "react";

/**
 * The drawing parts of the season rank badge (#753): the rim shapes, the
 * season's engraved rosette, the month emblems, the laurel and the December
 * snow. All of it sits on the badge's 200 by 240 box.
 *
 * Players keep these badges for good, so a past season's drawing must never
 * change: keep the rosette numbers and the emblems as they are.
 */

export type Rim = "burst" | "star" | "scallop" | "petal" | "milled" | "beaded";

/* --------------------------------- geometry -------------------------------- */

export const CX = 100;
export const CY = 150;
/** The rim's outer radius. */
export const R = 76;

export const round = (n: number) => Math.round(n * 10) / 10;

export function polar(
	r: number,
	deg: number,
	cx = CX,
	cy = CY
): [number, number] {
	const a = (deg * Math.PI) / 180;
	return [round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))];
}

/** A closed path through points given by radius as a function of angle. */
function radial(r: (rad: number) => number, samples: number): string {
	const out: string[] = [];
	for (let i = 0; i < samples; i += 1) {
		const t = (i / samples) * Math.PI * 2;
		const [x, y] = polar(r(t), (t * 180) / Math.PI);
		out.push(`${i === 0 ? "M" : "L"}${x} ${y}`);
	}
	return `${out.join("")}Z`;
}

/** A star with `points` tips between radius `outer` and `inner`. */
function star(points: number, outer: number, inner: number): string {
	const out: string[] = [];
	for (let i = 0; i < points * 2; i += 1) {
		const [x, y] = polar(i % 2 ? inner : outer, -90 + (i * 180) / points);
		out.push(`${i === 0 ? "M" : "L"}${x} ${y}`);
	}
	return `${out.join("")}Z`;
}

export function rimPath(rim: Rim): string {
	switch (rim) {
		case "burst":
			return star(24, R + 4, R - 8);
		case "star":
			return star(16, R + 2, R - 8);
		case "scallop":
			return radial((t) => R - 7 + 7 * Math.abs(Math.sin(6 * t)) ** 0.5, 288);
		case "petal":
			return radial((t) => R - 4 + 4 * Math.abs(Math.sin(8 * t)) ** 0.6, 288);
		case "milled":
			return star(72, R, R - 2.5);
		default:
			return radial(() => R, 96);
	}
}

/**
 * A small seeded random source: same season, same numbers. The classic
 * fract(sin) hash, plenty for picking a few drawing numbers.
 */
function seeded(seed: number): () => number {
	let n = 0;
	return () => {
		n += 1;
		const x = Math.sin(seed * 12.9898 + n * 78.233) * 43_758.5453;
		return x - Math.floor(x);
	};
}

const rosettes = new Map<number, string>();

/**
 * The engraving of a season's face: two rings of interlaced curves, like the
 * guilloche on a banknote, with lobes, depth and count drawn from the season
 * number. Cached per season.
 */
export function seasonRosette(season: number): string {
	const cached = rosettes.get(season);
	if (cached) {
		return cached;
	}
	const rand = seeded(season);
	const rings = [
		{ base: 30, lines: 5 + Math.floor(rand() * 3) },
		{ base: 15, lines: 3 + Math.floor(rand() * 2) },
	];
	const parts: string[] = [];
	for (const ring of rings) {
		const lobes = 5 + Math.floor(rand() * 7);
		const depth = 3 + rand() * 4;
		const ripple = 0.6 + rand() * 1.6;
		const harmonic = lobes * 2 + 1 + Math.floor(rand() * 3);
		for (let i = 0; i < ring.lines; i += 1) {
			const phase = (i * Math.PI * 2) / (ring.lines * lobes);
			parts.push(
				radial(
					(t) =>
						ring.base +
						depth * Math.sin(lobes * (t + phase)) +
						ripple * Math.sin(harmonic * t + i),
					96
				)
			);
		}
	}
	const d = parts.join("");
	rosettes.set(season, d);
	return d;
}

/* --------------------------------- emblems --------------------------------- */

/** The month's emblem in a 24 box around 0,0, struck in the metal's ink. */
export function MonthEmblem({ month, ink }: { month: number; ink: string }) {
	const line = {
		fill: "none",
		stroke: ink,
		strokeLinecap: "round" as const,
		strokeLinejoin: "round" as const,
		strokeWidth: 1.8,
	};
	const shapes: Record<number, ReactNode> = {
		0: (
			// January: a snowflake.
			<g {...line}>
				{[0, 60, 120].map((a) => (
					<g key={a} transform={`rotate(${a})`}>
						<path d="M0 -11V11" />
						<path d="M-3 -8L0 -5L3 -8M-3 8L0 5L3 8" />
					</g>
				))}
			</g>
		),
		1: (
			// February: a heart, for Love and War.
			<path
				d="M0 9C-11 1-10-9-4-9C-1.5-9 0-7 0-5C0-7 1.5-9 4-9C10-9 11 1 0 9Z"
				fill={ink}
			/>
		),
		2: (
			// March: a clover.
			<g fill={ink}>
				<circle cx="0" cy="-5.5" r="4.6" />
				<circle cx="4.8" cy="2.6" r="4.6" />
				<circle cx="-4.8" cy="2.6" r="4.6" />
				<path d="M0 2C1 6 2.5 9 5 11" {...line} />
			</g>
		),
		3: (
			// April: a rain drop.
			<path d="M0-11C5-4 8 0 8 4A8 8 0 0 1-8 4C-8 0-5-4 0-11Z" fill={ink} />
		),
		4: (
			// May: a flower.
			<g fill={ink}>
				{[0, 72, 144, 216, 288].map((a) => (
					<ellipse
						cy="-6"
						key={a}
						rx="3.4"
						ry="5.4"
						transform={`rotate(${a})`}
					/>
				))}
			</g>
		),
		5: (
			// June: the sun.
			<g>
				<circle fill={ink} r="5.5" />
				<g {...line}>
					{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
						<path d="M0-8.5V-11.5" key={a} transform={`rotate(${a})`} />
					))}
				</g>
			</g>
		),
		6: (
			// July: summer waves.
			<g {...line} strokeWidth={2}>
				<path d="M-11-3q2.75-4 5.5 0t5.5 0t5.5 0t5.5 0" />
				<path d="M-11 4q2.75-4 5.5 0t5.5 0t5.5 0t5.5 0" />
			</g>
		),
		7: (
			// August: a flame.
			<path
				d="M0-11C3-6 8-3 7 3C6.5 8 3 11 0 11C-3 11-7 8-7 3C-7-1-4-3-3-6C-2-3-1-2 0-1C1-4 1-8 0-11Z"
				fill={ink}
			/>
		),
		8: (
			// September: a falling leaf.
			<g>
				<path d="M-9 9C-9-3-1-10 10-10C10 1 3 9-9 9Z" fill={ink} />
				<path
					d="M-9 9L5-5"
					{...line}
					stroke="rgb(255 255 255 / 0.55)"
					strokeWidth={1.2}
				/>
			</g>
		),
		9: (
			// October: a pumpkin, for Scream Fortress.
			<g fill={ink}>
				<ellipse cx="-4.2" cy="1.5" rx="5" ry="7.5" />
				<ellipse cx="4.2" cy="1.5" rx="5" ry="7.5" />
				<ellipse cx="0" cy="1.5" rx="4.6" ry="8.2" />
				<path d="M0-6.5C0-9 1-10.5 3-11" {...line} />
			</g>
		),
		10: (
			// November: the moon and a star.
			<g fill={ink}>
				<path d="M2-10A10 10 0 1 0 10 4A8 8 0 1 1 2-10Z" />
				<path d="M8-10l1 2.4 2.5.3-1.9 1.7.5 2.5-2.1-1.3-2.1 1.3.5-2.5-1.9-1.7 2.5-.3Z" />
			</g>
		),
		11: (
			// December: holly, for Smissmas.
			<g fill={ink}>
				<path d="M-1 1C-4-1-7-1-10 1C-9-1-10-3-11-4C-8-4-6-6-6-8C-4-6-1-5 0-2Z" />
				<path d="M1 1C4-1 7-1 10 1C9-1 10-3 11-4C8-4 6-6 6-8C4-6 1-5 0-2Z" />
				<circle cx="0" cy="4" r="2.6" />
				<circle cx="-3.4" cy="7.6" r="2.4" />
				<circle cx="3.4" cy="7.6" r="2.4" />
			</g>
		),
	};
	return <>{shapes[month] ?? shapes[0]}</>;
}

/* ---------------------------------- parts ---------------------------------- */

const LEAF = "M0 0C4-5 12-5 16 0C12 5 4 5 0 0Z";

/** One laurel branch up the left side; the right is its mirror. */
export function Laurel({
	leaves,
	fill,
	edge,
}: {
	leaves: number;
	fill: string;
	edge: string;
}) {
	const from = 112;
	const step = 14;
	const stem: string[] = [];
	for (let i = 0; i <= leaves; i += 1) {
		const [x, y] = polar(R + 9, from + i * step);
		stem.push(`${i === 0 ? "M" : "L"}${x} ${y}`);
	}
	return (
		<g>
			<path
				d={stem.join("")}
				fill="none"
				stroke={edge}
				strokeLinecap="round"
				strokeWidth={2.2}
			/>
			{Array.from({ length: leaves }, (_, i) => {
				const deg = from + 6 + i * step;
				const out = i % 2 === 0;
				const [x, y] = polar(R + (out ? 12 : 6), deg);
				const turn = deg + 90 + (out ? -34 : 34);
				return (
					<path
						d={LEAF}
						fill={fill}
						key={deg}
						stroke={edge}
						strokeLinejoin="round"
						strokeWidth={1.3}
						transform={`translate(${x} ${y}) rotate(${round(turn + 180)})`}
					/>
				);
			})}
		</g>
	);
}

/** Snow resting on the top of the rim, for the Christmas Season. */
export function SnowCap() {
	const top: string[] = [];
	for (let i = 0; i <= 14; i += 1) {
		const [x, y] = polar(R + 3, 232 + i * 5.4);
		top.push(`${i === 0 ? "M" : "L"}${x} ${round(y - 2.5)}`);
	}
	return (
		<path
			d={`${top.join("")}Q${polar(R - 6, 306).join(" ")} ${polar(R - 9, 298).join(" ")}Q${polar(R - 3, 290).join(" ")} ${polar(R - 12, 280).join(" ")}Q${polar(R - 4, 268).join(" ")} ${polar(R - 8, 255).join(" ")}Q${polar(R - 2, 246).join(" ")} ${polar(R - 7, 238).join(" ")}Q${polar(R - 3, 232).join(" ")} ${top[0]?.slice(1)}Z`}
			fill="#f7fbff"
			stroke="#9fb3c8"
			strokeLinejoin="round"
			strokeWidth={1.2}
		/>
	);
}

export function HollyTop() {
	return (
		<g transform={`translate(${polar(R + 2, 238).join(" ")}) rotate(-28)`}>
			<path
				d="M-1 1C-5-1-10-1-14 1C-13-1-14-4-15-5C-11-5-8-8-8-11C-5-8-1-7 0-3Z"
				fill="#1f6b3a"
				stroke="#0d3a1e"
				strokeWidth={1.2}
			/>
			<path
				d="M1 1C5-1 10-1 14 1C13-1 14-4 15-5C11-5 8-8 8-11C5-8 1-7 0-3Z"
				fill="#2a8048"
				stroke="#0d3a1e"
				strokeWidth={1.2}
			/>
			<circle cx="0" cy="3" fill="#c8202b" r="3.4" stroke="#5c0b10" />
			<circle cx="-4.2" cy="6.8" fill="#d8303a" r="3" stroke="#5c0b10" />
			<circle cx="4" cy="6.6" fill="#b81b26" r="3" stroke="#5c0b10" />
		</g>
	);
}
