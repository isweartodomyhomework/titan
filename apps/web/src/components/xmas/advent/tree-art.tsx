// The fireplace room (./scene.tsx), part three: the Christmas tree in the
// right corner, in five tiers of branches, with strings of lights, baubles,
// a star on top and a skirt at its foot. Lit from the fire on its left, so
// the right side of each tier is in shade. SVG children, no hooks.
import { round1, seededRandom } from "../shared/season";
import { BULBS } from "./room-art";

const CX = 1012;
/** Each tier: its tip, its bottom edge and half its width there. */
const TIERS: readonly [top: number, bottom: number, half: number][] = [
	[52, 172, 62],
	[108, 254, 100],
	[176, 342, 132],
	[252, 422, 160],
	[330, 498, 186],
];
const BAUBLES = ["#c2392f", "#d9a441", "#3f74c2", "#ece4d0", "#9a46b0"];

/** A tier's outline: a curved cone with a scalloped bottom edge. */
function tierPath(top: number, bottom: number, half: number): string {
	const scallops = Math.max(4, Math.round(half / 22));
	const step = (half * 2) / scallops;
	let d = `M ${CX} ${top} C ${CX - half * 0.3} ${top + (bottom - top) * 0.4} ${CX - half * 0.8} ${bottom - 18} ${CX - half} ${bottom - 6}`;
	for (let i = 0; i < scallops; i += 1) {
		const a = CX - half + i * step;
		d += ` Q ${round1(a + step / 2)} ${bottom + 10} ${round1(a + step)} ${i === scallops - 1 ? bottom - 6 : bottom}`;
	}
	d += ` C ${CX + half * 0.8} ${bottom - 18} ${CX + half * 0.3} ${top + (bottom - top) * 0.4} ${CX} ${top} Z`;
	return d;
}

/** Where a string of lights crosses a tier, sagging, as points. */
function lightString(top: number, bottom: number, half: number) {
	const y = top + (bottom - top) * 0.66;
	const reach = half * 0.78;
	return Array.from({ length: 7 }, (_, i) => {
		const t = i / 6;
		return {
			x: round1(CX - reach + reach * 2 * t),
			y: round1(y + Math.sin(t * Math.PI) * 14 - t * 10),
		};
	});
}

/** The five-pointed star on top, with its glow. */
function Star() {
	const points = Array.from({ length: 10 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const r = i % 2 ? 11 : 26;
		return `${round1(CX + Math.cos(a) * r)},${round1(48 + Math.sin(a) * r)}`;
	}).join(" ");
	return (
		<>
			<ellipse
				className="rm-star"
				cx={CX}
				cy="48"
				fill="url(#rm-warm)"
				rx="70"
				ry="64"
			/>
			<polygon fill="#f0a53a" points={points} />
			<polygon
				fill="#ffd166"
				points={points}
				transform={`translate(${CX} 48) scale(0.78) translate(${-CX} -48)`}
			/>
			<circle cx={CX - 5} cy="42" fill="#fff" opacity="0.6" r="3" />
		</>
	);
}

/** The tree, from the skirt on the floor to the star. */
export function Tree() {
	const random = seededRandom(57);
	const baubles = TIERS.flatMap(([top, bottom, half], t) =>
		Array.from({ length: 2 + t }, (_, i) => {
			const yy = top + (bottom - top) * (0.45 + random() * 0.42);
			const span = half * ((yy - top) / (bottom - top)) * 0.82;
			return {
				fill: BAUBLES[(t * 3 + i) % BAUBLES.length] ?? "#c2392f",
				r: round1(5.5 + random() * 3.5),
				x: round1(CX - span + random() * span * 2),
				y: round1(yy),
			};
		})
	);
	return (
		<g>
			<rect fill="#4a2b19" height="34" width="26" x={CX - 13} y="488" />
			<ellipse cx={CX} cy="524" fill="#7d2326" rx="158" ry="22" />
			<ellipse
				cx={CX}
				cy="526"
				fill="none"
				rx="158"
				ry="22"
				stroke="#f1ece2"
				strokeDasharray="1 9"
				strokeLinecap="round"
				strokeWidth="9"
			/>
			{TIERS.slice()
				.reverse()
				.map(([top, bottom, half]) => (
					<g key={top}>
						<path d={tierPath(top, bottom, half)} fill="#1d5639" />
						<path
							d={`M ${CX} ${top} C ${CX + half * 0.3} ${top + (bottom - top) * 0.4} ${CX + half * 0.8} ${bottom - 18} ${CX + half} ${bottom - 6} L ${CX + half * 0.2} ${bottom + 4} Z`}
							fill="#08160f"
							opacity="0.32"
						/>
						<path
							d={`M ${CX - 4} ${top + 16} C ${CX - half * 0.3} ${top + (bottom - top) * 0.5} ${CX - half * 0.7} ${bottom - 22} ${CX - half * 0.86} ${bottom - 10}`}
							fill="none"
							opacity="0.22"
							stroke="#9fe0b4"
							strokeLinecap="round"
							strokeWidth="3"
						/>
					</g>
				))}
			{TIERS.map(([top, bottom, half], t) => {
				const lights = lightString(top, bottom, half);
				return (
					<g key={top}>
						<polyline
							fill="none"
							opacity="0.6"
							points={lights.map((p) => `${p.x},${p.y}`).join(" ")}
							stroke="#2b1a10"
							strokeWidth="1.2"
						/>
						{lights.map((p, i) => (
							<circle
								className="rm-bulb"
								cx={p.x}
								cy={p.y}
								fill={BULBS[(t + i) % BULBS.length]}
								key={p.x}
								r="3.8"
								style={{
									animationDelay: `${round1(((t * 7 + i * 3) % 9) * 0.3)}s`,
								}}
							/>
						))}
					</g>
				);
			})}
			{baubles.map((b) => (
				<g key={`${b.x}:${b.y}`}>
					<rect
						fill="#d9a441"
						height="3"
						width="4"
						x={b.x - 2}
						y={b.y - b.r - 2}
					/>
					<circle cx={b.x} cy={b.y} fill={b.fill} r={b.r} />
					<circle
						cx={b.x + b.r * 0.35}
						cy={b.y + b.r * 0.2}
						fill="#000"
						opacity="0.18"
						r={b.r * 0.7}
					/>
					<circle
						cx={round1(b.x - b.r * 0.35)}
						cy={round1(b.y - b.r * 0.35)}
						fill="#fff"
						opacity="0.65"
						r={round1(b.r * 0.28)}
					/>
				</g>
			))}
			<Star />
		</g>
	);
}
