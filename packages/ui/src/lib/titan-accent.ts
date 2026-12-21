// The titan accent gradient (#1159) for SVG and canvas art, which cannot read
// CSS custom properties: the stops and direction of Ryu's Pro plan badge.
// styles/titan-accent.css holds the same stops as `--titan-accent`;
// titan-accent.test.ts keeps the two in step.

/** One stop: where it sits (0 to 1), its colour, and that colour in oklch. */
export interface TitanAccentStop {
	at: number;
	color: string;
	oklch: readonly [l: number, c: number, h: number];
}

/** The CSS angle of the gradient (0deg points up, 90deg points right). */
export const TITAN_ACCENT_ANGLE = 15;

/** Text colour on the gradient: the stops are near white. */
export const TITAN_ACCENT_INK = "#0b0b14";

export const TITAN_ACCENT_STOPS: readonly TitanAccentStop[] = [
	{ at: 0, color: "#9effef", oklch: [0.935, 0.095, 182.5] },
	{ at: 0.17, color: "#d1ffd6", oklch: [0.957, 0.072, 148] },
	{ at: 0.34, color: "#fff8ad", oklch: [0.968, 0.094, 103.5] },
	{ at: 0.51, color: "#a3edff", oklch: [0.904, 0.077, 214.6] },
	{ at: 0.68, color: "#bdbdff", oklch: [0.822, 0.092, 284.2] },
	{ at: 0.85, color: "#ffb8eb", oklch: [0.864, 0.104, 337.2] },
	{ at: 1, color: "#ffdda3", oklch: [0.913, 0.083, 80.7] },
];

/** The stop colours in order, for art that hands out one colour at a time. */
export const TITAN_ACCENT_COLORS: readonly string[] = TITAN_ACCENT_STOPS.map(
	(s) => s.color
);

/** The gradient as a CSS `background-image`, for inline styles. */
export const TITAN_ACCENT_GRADIENT = `linear-gradient(${TITAN_ACCENT_ANGLE}deg, ${TITAN_ACCENT_STOPS.map(
	(s) => `${s.color} ${Math.round(s.at * 100)}%`
).join(", ")})`;

/**
 * The ends of an SVG `linearGradient` (gradientUnits="userSpaceOnUse") that
 * draws the gradient like CSS does on the box x, y, width, height: through
 * the box centre at the CSS angle, long enough that the corners take the
 * first and last stop.
 */
export function titanAccentLine(
	x: number,
	y: number,
	width: number,
	height: number
): { x1: number; x2: number; y1: number; y2: number } {
	const rad = (TITAN_ACCENT_ANGLE * Math.PI) / 180;
	const dx = Math.sin(rad);
	const dy = -Math.cos(rad);
	const half =
		(Math.abs(width * Math.sin(rad)) + Math.abs(height * Math.cos(rad))) / 2;
	const cx = x + width / 2;
	const cy = y + height / 2;
	return {
		x1: cx - dx * half,
		x2: cx + dx * half,
		y1: cy - dy * half,
		y2: cy + dy * half,
	};
}
