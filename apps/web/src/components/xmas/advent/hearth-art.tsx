// The fireplace room (./scene.tsx), part two: the stone fireplace with a log
// fire, the hearth, the wooden mantel with candles, a lit garland and three
// stockings, and the wreath above it. SVG children, no hooks; the fire, the
// candle flames and the bulbs move in ./advent.css.
import { round1, seededRandom } from "../shared/season";
import { BULBS } from "./room-art";

const STONES = ["#7b6c62", "#6e6057", "#86766a", "#655850", "#74655b"];

/** The opening of the fireplace: an arch from (505, 470) up to y 292. */
const OPENING = "M505 470 V332 Q505 292 545 292 H655 Q695 292 695 332 V470 Z";

/** Rough stones around the opening, laid in courses. */
function Stonework() {
	const random = seededRandom(41);
	const stones: { h: number; w: number; x: number; y: number; fill: string }[] =
		[];
	for (let y = 214; y < 470; ) {
		const h = 22 + Math.round(random() * 8);
		for (let x = 430 - random() * 30; x < 770; ) {
			const w = 34 + Math.round(random() * 28);
			stones.push({
				fill: STONES[Math.floor(random() * STONES.length)] ?? "#74655b",
				h: Math.min(h, 470 - y) - 3,
				w: w - 3,
				x: round1(x),
				y,
			});
			x += w;
		}
		y += h;
	}
	return (
		<>
			<clipPath id="rm-stone">
				<rect height="256" width="340" x="430" y="214" />
			</clipPath>
			<rect fill="#3d322c" height="256" width="340" x="430" y="214" />
			<g clipPath="url(#rm-stone)">
				{stones.map((s) => (
					<g key={`${s.x}:${s.y}`}>
						<rect
							fill={s.fill}
							height={s.h}
							rx="6"
							width={s.w}
							x={s.x}
							y={s.y}
						/>
						<rect
							fill="#fff"
							height="3"
							opacity="0.1"
							rx="1.5"
							width={round1(s.w - 8)}
							x={round1(s.x + 4)}
							y={s.y + 2}
						/>
					</g>
				))}
			</g>
		</>
	);
}

/** One tongue of flame, its bottom at (x, y). */
function Flame({
	x,
	y,
	h,
	w,
	fill,
	delay,
}: {
	x: number;
	y: number;
	h: number;
	w: number;
	fill: string;
	delay: number;
}) {
	return (
		<path
			className="rm-flame"
			d={`M ${x - w / 2} ${y} C ${x - w / 2} ${y - h * 0.45} ${x - w * 0.1} ${y - h * 0.6} ${x} ${y - h} C ${x + w * 0.2} ${y - h * 0.62} ${x + w / 2} ${y - h * 0.5} ${x + w / 2} ${y} Z`}
			fill={fill}
			style={{ animationDelay: `${delay}s` }}
		/>
	);
}

/** The fire: logs, three layers of flame, embers, and the light it throws. */
function Fire() {
	const tongues: [number, number, number][] = [
		[556, 92, 46],
		[586, 124, 54],
		[614, 108, 50],
		[644, 86, 44],
	];
	return (
		<>
			<path d={OPENING} fill="#140b08" />
			<ellipse
				className="rm-glow"
				cx="600"
				cy="440"
				fill="url(#rm-warm)"
				rx="120"
				ry="90"
			/>
			{tongues.map(([x, h, w], i) => (
				<Flame
					delay={-i * 0.31}
					fill="#d9461f"
					h={h}
					key={`o${x}`}
					w={w}
					x={x}
					y={452}
				/>
			))}
			{tongues.map(([x, h, w], i) => (
				<Flame
					delay={-i * 0.27 - 0.5}
					fill="#f5922b"
					h={h * 0.72}
					key={`m${x}`}
					w={w * 0.7}
					x={x + 2}
					y={452}
				/>
			))}
			{tongues.map(([x, h, w], i) => (
				<Flame
					delay={-i * 0.23 - 0.9}
					fill="#ffd45e"
					h={h * 0.44}
					key={`i${x}`}
					w={w * 0.42}
					x={x + 1}
					y={452}
				/>
			))}
			<rect
				fill="#4a2a17"
				height="16"
				rx="8"
				transform="rotate(-8 560 456)"
				width="96"
				x="512"
				y="446"
			/>
			<rect
				fill="#5b3520"
				height="16"
				rx="8"
				transform="rotate(7 640 456)"
				width="100"
				x="592"
				y="446"
			/>
			<circle cx="522" cy="455" fill="#c48a5a" r="6" />
			<circle cx="686" cy="460" fill="#c48a5a" r="6" />
			{[
				[548, 466],
				[580, 468],
				[606, 465],
				[634, 468],
				[662, 466],
			].map(([cx, cy], i) => (
				<circle
					className="rm-ember"
					cx={cx}
					cy={cy}
					fill="#ff8a3a"
					key={`${cx}`}
					r="2.6"
					style={{ animationDelay: `${-i * 0.4}s` }}
				/>
			))}
			<path d={OPENING} fill="none" stroke="#2a1d17" strokeWidth="6" />
		</>
	);
}

/** A stocking hanging from the mantel by its loop. */
function Stocking({ x, body, toe }: { x: number; body: string; toe: 1 | -1 }) {
	const t = toe;
	return (
		<g>
			<path d={`M ${x} 206 v 8`} stroke="#d9a441" strokeWidth="2" />
			<path
				d={`M ${x - 13} 222 H ${x + 13} V 262 C ${x + 13} 270 ${x + 13 * t + 10 * t} 270 ${x + 22 * t} 276 C ${x + 28 * t} 282 ${x + 18 * t} 292 ${x + 6 * t} 290 C ${x - 8 * t} 288 ${x - 13 * t} 280 ${x - 13 * t} 268 Z`}
				fill={body}
			/>
			<path
				d={`M ${x - 13} 260 C ${x - 2} 264 ${x + 4} 262 ${x + 13} 258`}
				fill="none"
				opacity="0.25"
				stroke="#000"
				strokeWidth="3"
			/>
			<rect fill="#f2ede3" height="14" rx="5" width="32" x={x - 16} y="212" />
		</g>
	);
}

/** The fireplace, mantel and everything on and around it. */
export function Hearth() {
	return (
		<>
			<ellipse
				className="rm-glow"
				cx="600"
				cy="500"
				fill="url(#rm-warm)"
				opacity="0.6"
				rx="280"
				ry="62"
			/>
			<Stonework />
			<Fire />
			<path d="M412 470 H788 L806 492 H394 Z" fill="#6c5e56" />
			<path d="M412 470 H788 L790 473 H410 Z" fill="#fff" opacity="0.15" />
			<rect fill="#463a33" height="6" width="412" x="394" y="492" />
			<Wreath />
			<rect fill="#6e4024" height="8" rx="2" width="396" x="402" y="176" />
			<rect fill="#5a321b" height="16" width="380" x="410" y="184" />
			<rect
				fill="#fff"
				height="1.6"
				opacity="0.18"
				width="396"
				x="402"
				y="176"
			/>
			<path
				d="M420 200 H452 L446 220 H426 Z M748 200 H780 L774 220 H754 Z"
				fill="#4a2916"
			/>
			<Candle x={546} />
			<Candle x={654} />
			<MantelGarland />
			<Stocking body="#b8312f" toe={-1} x={456} />
			<Stocking body="#2f6b4a" toe={1} x={600} />
			<Stocking body="#3b4f8f" toe={1} x={744} />
		</>
	);
}

function Candle({ x }: { x: number }) {
	return (
		<g>
			<ellipse cx={x} cy="150" fill="url(#rm-warm)" rx="26" ry="30" />
			<rect fill="#efe3c5" height="34" rx="2" width="11" x={x - 5.5} y="142" />
			<rect
				fill="#fff"
				height="34"
				opacity="0.35"
				width="3"
				x={x - 4}
				y="142"
			/>
			<ellipse
				className="rm-candle"
				cx={x}
				cy="134"
				fill="#ffd166"
				rx="3.6"
				ry="7"
			/>
			<ellipse cx={x} cy="136" fill="#fff6d6" rx="1.6" ry="3.4" />
		</g>
	);
}

/** Pine swags along the front of the mantel, with lights in them. */
function MantelGarland() {
	const swags = [
		[404, 536],
		[536, 664],
		[664, 796],
	];
	return (
		<g>
			{swags.map(([a = 0, b = 0], i) => {
				const path = `M ${a} 192 Q ${(a + b) / 2} 228 ${b} 192`;
				return (
					<g key={a}>
						<path d={path} fill="none" stroke="#1b4a31" strokeWidth="12" />
						<path
							d={path}
							fill="none"
							opacity="0.7"
							stroke="#2f7550"
							strokeDasharray="2 5"
							strokeWidth="8"
						/>
						{[0.2, 0.4, 0.6, 0.8].map((t, k) => (
							<circle
								className="rm-bulb"
								cx={round1(a + (b - a) * t)}
								cy={round1(192 + 72 * t * (1 - t) + 4)}
								fill={BULBS[(i * 2 + k) % BULBS.length]}
								key={t}
								r="3.4"
								style={{
									animationDelay: `${round1(((i * 3 + k) % 5) * 0.45)}s`,
								}}
							/>
						))}
					</g>
				);
			})}
		</g>
	);
}

/** The wreath above the mantel, with berries and a red bow. */
function Wreath() {
	const leaves = Array.from({ length: 22 }, (_, i) => (i / 22) * Math.PI * 2);
	return (
		<g>
			<circle
				cx="600"
				cy="96"
				fill="none"
				r="42"
				stroke="#173f2b"
				strokeWidth="22"
			/>
			{leaves.map((a, i) => (
				<ellipse
					cx={round1(600 + Math.cos(a) * 42)}
					cy={round1(96 + Math.sin(a) * 42)}
					fill={i % 2 ? "#2a6a47" : "#22593c"}
					key={a}
					rx="10"
					ry="6"
					transform={`rotate(${round1((a * 180) / Math.PI + 60)} ${round1(600 + Math.cos(a) * 42)} ${round1(96 + Math.sin(a) * 42)})`}
				/>
			))}
			{leaves
				.filter((_, i) => i % 3 === 0)
				.map((a) => (
					<circle
						cx={round1(600 + Math.cos(a + 0.12) * 47)}
						cy={round1(96 + Math.sin(a + 0.12) * 47)}
						fill="#d23a32"
						key={a}
						r="3.4"
					/>
				))}
			<path
				d="M600 140 C584 126 568 132 572 146 C576 156 592 150 600 140 Z"
				fill="#c2392f"
			/>
			<path
				d="M600 140 C616 126 632 132 628 146 C624 156 608 150 600 140 Z"
				fill="#c2392f"
			/>
			<path
				d="M598 140 L588 168 L596 164 L600 170 Z M602 140 L612 168 L604 164 L600 170 Z"
				fill="#9e2a24"
			/>
			<circle cx="600" cy="140" fill="#d9483d" r="5" />
		</g>
	);
}
