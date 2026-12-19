import { cn } from "@hype/ui/lib/utils";
import { useId } from "react";

interface Metal {
	dark: string;
	ink: string;
	light: string;
	mid: string;
}

/** The metal of each badge: the first four rebirths, then the long road. */
const METALS: readonly (Metal & { from: number })[] = [
	{
		dark: "#7a3a1c",
		from: 1,
		ink: "#3a1606",
		light: "#f2b48a",
		mid: "#c9743f",
	},
	{
		dark: "#5c6672",
		from: 2,
		ink: "#1d242c",
		light: "#f3f6fa",
		mid: "#aab4c0",
	},
	{
		dark: "#8a5a08",
		from: 3,
		ink: "#3d2500",
		light: "#ffe9a0",
		mid: "#e3ac2e",
	},
	{
		dark: "#0f5c63",
		from: 4,
		ink: "#04282c",
		light: "#c4f7f2",
		mid: "#45b9bd",
	},
	{
		dark: "#7a1010",
		from: 5,
		ink: "#ffffff",
		light: "#ff9a76",
		mid: "#cf2f1f",
	},
	{
		dark: "#14532d",
		from: 10,
		ink: "#ffffff",
		light: "#86efac",
		mid: "#1c8a4b",
	},
	{
		dark: "#3b1578",
		from: 25,
		ink: "#ffffff",
		light: "#d3b4ff",
		mid: "#7339d1",
	},
	{
		dark: "#14161c",
		from: 50,
		ink: "#ffd977",
		light: "#8b93a7",
		mid: "#333948",
	},
];

const metalOf = (rebirths: number): Metal =>
	METALS.filter((m) => rebirths >= m.from).at(-1) ?? (METALS[0] as Metal);

/** Eight points of a ring of flames around the coin, every 45 degrees. */
const FLAMES = [0, 45, 90, 135, 180, 225, 270, 315];

/** The coin and its number: the full badge, or the compact one for rows. */
const FACE = {
	compact: { coin: 23, ring: false },
	full: { coin: 19, ring: true },
} as const;

/** Font size of the number, in the badge's 64-unit box. */
function numberSize(rebirths: number, compact: boolean): number {
	if (compact) {
		return rebirths >= 100 ? 23 : 31;
	}
	return rebirths >= 10 ? 15 : 17;
}

/**
 * A rebirth badge: a coin with the number of rebirths in a ring of flames.
 * `earned={false}` draws it as an empty place, for the badges still to come.
 * `compact` is the one for name rows (16 to 32 pixels): a bigger coin with
 * just the number, so it still reads at that size. `label` replaces the
 * spoken and hover text.
 */
export function RebirthBadgeArt({
	className,
	compact = false,
	earned = true,
	label: spoken,
	rebirths,
	size = 56,
}: {
	className?: string;
	compact?: boolean;
	earned?: boolean;
	label?: string;
	rebirths: number;
	size?: number;
}) {
	const id = `rb${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
	const metal = metalOf(rebirths);
	const face = compact ? FACE.compact : FACE.full;
	const label =
		spoken ??
		`${rebirths} ${rebirths === 1 ? "rebirth" : "rebirths"}${earned ? "" : ", not earned yet"}`;
	return (
		<svg
			aria-label={label}
			className={cn("shrink-0", !earned && "opacity-35 grayscale", className)}
			height={size}
			role="img"
			viewBox="0 0 64 64"
			width={size}
			xmlns="http://www.w3.org/2000/svg"
		>
			<title>{label}</title>
			<defs>
				<linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" stopColor={metal.light} />
					<stop offset="1" stopColor={metal.mid} />
				</linearGradient>
				<linearGradient id={`${id}m`} x1="0" x2="1" y1="0" y2="1">
					<stop offset="0" stopColor={metal.light} />
					<stop offset="0.45" stopColor={metal.mid} />
					<stop offset="1" stopColor={metal.dark} />
				</linearGradient>
			</defs>
			{FLAMES.map((turn) => (
				<path
					d="M32 1C34 6 40 8 39 14C38 19 26 19 25 14C24.6 10 29 8 32 1Z"
					fill={`url(#${id}f)`}
					key={turn}
					stroke={metal.dark}
					strokeWidth="1"
					transform={`rotate(${turn} 32 32)`}
				/>
			))}
			<circle cx="32" cy="32" fill={metal.dark} r={face.coin + 2} />
			<circle cx="32" cy="32" fill={`url(#${id}m)`} r={face.coin} />
			{face.ring ? (
				<circle
					cx="32"
					cy="32"
					fill="none"
					opacity="0.55"
					r="15.5"
					stroke={metal.dark}
					strokeWidth="1"
				/>
			) : null}
			<text
				dominantBaseline="central"
				fill={metal.ink}
				fontFamily="var(--font-display, inherit)"
				fontSize={numberSize(rebirths, compact)}
				fontWeight="800"
				textAnchor="middle"
				x="32"
				y="32.5"
			>
				{compact ? rebirths : `R${rebirths}`}
			</text>
		</svg>
	);
}
