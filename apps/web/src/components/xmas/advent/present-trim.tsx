// The trim of a present (./present-art.tsx): the bow on the lid, the paper
// tag with the day, and the snow on the lid of a snowed-in present. SVG
// children, no hooks. Each sits in an outer group so CSS can move it
// (`.pr-bow`, `.pr-tag`, `.pr-snow` in ./presents.css) while the inner group
// keeps its own placement.
import { round1 } from "../shared/season";
import type { Geometry } from "./present-art";
import type { Wrap } from "./present-wraps";

/** The bow: two loops with a hollow, a knot and two tails, in a unit box. */
export function Bow({
	cx,
	cy,
	size,
	wrap,
}: {
	cx: number;
	cy: number;
	size: number;
	wrap: Wrap;
}) {
	return (
		<g className="pr-bow">
			<g
				transform={`translate(${round1(cx)} ${round1(cy)}) scale(${round1(size * 10) / 10})`}
			>
				<path
					d="M0 0 L-0.62 0.62 L-0.5 0.74 L-0.36 0.6 L-0.08 0.12 Z"
					fill={wrap.ribbonDark}
				/>
				<path
					d="M0.02 0 L0.5 0.66 L0.64 0.56 L0.6 0.42 L0.12 0.06 Z"
					fill={wrap.ribbonDark}
				/>
				<path
					d="M0 0 C-0.3 -0.62 -1.08 -0.82 -1.1 -0.28 C-1.1 0.16 -0.5 0.16 0 0 Z"
					fill={wrap.ribbon}
				/>
				<path
					d="M-0.14 -0.08 C-0.38 -0.44 -0.86 -0.56 -0.88 -0.26 C-0.88 -0.04 -0.48 0 -0.14 -0.08 Z"
					fill={wrap.ribbonDark}
					opacity="0.75"
				/>
				<path
					d="M0 0 C0.34 -0.7 1.16 -0.86 1.16 -0.3 C1.16 0.12 0.52 0.16 0 0 Z"
					fill={wrap.ribbon}
				/>
				<path
					d="M0.14 -0.08 C0.42 -0.48 0.94 -0.6 0.94 -0.28 C0.94 -0.04 0.5 0 0.14 -0.08 Z"
					fill={wrap.ribbonDark}
					opacity="0.75"
				/>
				<path
					d="M-0.9 -0.42 C-0.7 -0.66 -0.36 -0.62 -0.2 -0.36"
					fill="none"
					opacity="0.55"
					stroke="#fff"
					strokeLinecap="round"
					strokeWidth="0.08"
				/>
				<ellipse cx="0" cy="-0.02" fill={wrap.ribbon} rx="0.22" ry="0.17" />
				<ellipse
					cx="-0.05"
					cy="-0.07"
					fill="#fff"
					opacity="0.35"
					rx="0.09"
					ry="0.05"
				/>
			</g>
		</g>
	);
}

/**
 * The paper tag tied to the ribbon, lying on the front of the box, with the
 * day in large figures. It keeps a readable size on the smallest boxes.
 */
export function Tag({ g, day }: { g: Geometry; day: number }) {
	const { cx, band, bodyTop, w } = g;
	const s = Math.max(0.95, Math.min(1.5, w / 64));
	const tx = round1(cx - band / 2 + 1);
	const ty = round1(bodyTop + 3);
	return (
		<g className="pr-tag">
			<g
				transform={`translate(${tx} ${ty}) rotate(-9) scale(${round1(s * 10) / 10})`}
			>
				<path
					d="M-1 0 C-2 2 -3 4 -4 6"
					fill="none"
					stroke="#7a5a32"
					strokeWidth="0.9"
				/>
				<path
					d="M-27 2.6 H-6 L-1 8.6 L-6 14.6 H-27 Z"
					fill="#000"
					opacity="0.18"
					transform="translate(0.8 1.2)"
				/>
				<path d="M-27 1.4 H-6 L-1 7.4 L-6 13.4 H-27 Z" fill="#f7efd9" />
				<path d="M-27 10.6 H-3.4 L-6 13.4 H-27 Z" fill="#000" opacity="0.06" />
				<circle cx="-5" cy="7.4" fill="#7a5a32" r="1.1" />
				<text
					className="pr-day"
					fill="#5a2418"
					fontSize="10.6"
					fontWeight="800"
					textAnchor="middle"
					x="-15.6"
					y="11.2"
				>
					{day}
				</text>
			</g>
		</g>
	);
}

/** Drifted snow on the lid of a snowed-in present. */
export function SnowCap({ g }: { g: Geometry }) {
	const { x, w, o, top, dx, dy } = g;
	const l = x - o - 1;
	const r = x + w + o + 1;
	// Lumps along the back edge, drips along the front edge.
	const n = Math.max(3, Math.round(w / 16));
	const back: string[] = [];
	const front: string[] = [];
	for (let i = 1; i <= n; i += 1) {
		const t0 = (i - 1) / n;
		const t1 = i / n;
		const bump = 3 + (i % 2) * 2.5;
		back.push(
			`Q ${round1(l + dx + ((r - l) * (t0 + t1)) / 2)} ${round1(top + dy - bump - 2)} ${round1(l + dx + (r - l) * t1)} ${round1(top + dy - 1)}`
		);
		const drip = 4 + ((i + 1) % 2) * 3.5;
		front.push(
			`Q ${round1(r - ((r - l) * (t0 + t1)) / 2)} ${round1(top + drip + 2)} ${round1(r - (r - l) * t1)} ${round1(top + 2)}`
		);
	}
	return (
		<g className="pr-snow">
			<path
				d={`M ${round1(l)} ${round1(top + 2)} L ${round1(l + dx)} ${round1(top + dy - 1)} ${back.join(" ")} Q ${round1(r + dx + 3)} ${round1(top + dy + 2)} ${round1(r + dx * 0.5)} ${round1(top + dy / 2 + 4)} L ${round1(r)} ${round1(top + 2)} ${front.join(" ")} Z`}
				fill="#f3f7fd"
			/>
			<path
				d={`M ${round1(l + 3)} ${round1(top + 3)} H ${round1(r - 3)}`}
				opacity="0.5"
				stroke="#c8d6ea"
				strokeWidth="1.4"
			/>
		</g>
	);
}
