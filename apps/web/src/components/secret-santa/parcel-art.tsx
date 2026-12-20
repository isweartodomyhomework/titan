import type { SantaPaper } from "@hype/contracts/secret-santa";
import { useId } from "react";

/**
 * The drawn wrapping papers for the paper picker. Each is a small SVG pattern;
 * the colours are the page tokens of secret-santa.css, so a paper looks the
 * same in light and dark.
 */
function PaperPattern({ id, paper }: { id: string; paper: SantaPaper }) {
	switch (paper) {
		case "candy":
			return (
				<pattern
					height="18"
					id={id}
					patternTransform="rotate(35)"
					patternUnits="userSpaceOnUse"
					width="18"
				>
					<rect fill="var(--sd-cream)" height="18" width="18" />
					<rect fill="var(--sd-wax)" height="18" width="7" />
					<rect fill="var(--sd-pine)" height="18" width="1.5" x="11.5" />
				</pattern>
			);
		case "pine":
			return (
				<pattern height="26" id={id} patternUnits="userSpaceOnUse" width="26">
					<rect fill="var(--sd-pine)" height="26" width="26" />
					<path
						d="M6 16 L6 6 M6 8 L3 11 M6 8 L9 11 M6 11 L2.5 14.5 M6 11 L9.5 14.5"
						fill="none"
						stroke="var(--sd-cream)"
						strokeLinecap="round"
						strokeWidth="1.1"
					/>
					<circle cx="19" cy="20" fill="var(--sd-wax)" r="1.8" />
				</pattern>
			);
		case "frost":
			return (
				<pattern height="20" id={id} patternUnits="userSpaceOnUse" width="20">
					<rect fill="var(--sd-frost)" height="20" width="20" />
					<circle cx="5" cy="5" fill="var(--sd-cream)" r="1.6" />
					<circle cx="15" cy="15" fill="var(--sd-cream)" r="1.1" />
					<path
						d="M15 2 L15 8 M12 5 L18 5"
						stroke="var(--sd-cream)"
						strokeLinecap="round"
						strokeWidth="1"
					/>
				</pattern>
			);
		case "tartan":
			return (
				<pattern height="24" id={id} patternUnits="userSpaceOnUse" width="24">
					<rect fill="var(--sd-wax)" height="24" width="24" />
					<rect fill="var(--sd-wax-shade)" height="24" width="8" x="8" />
					<rect
						fill="var(--sd-wax-shade)"
						height="8"
						opacity="0.7"
						width="24"
						y="8"
					/>
					<rect
						fill="var(--sd-pine)"
						height="24"
						opacity="0.8"
						width="1.5"
						x="3"
					/>
					<rect
						fill="var(--sd-cream)"
						height="1.2"
						opacity="0.75"
						width="24"
						y="20"
					/>
				</pattern>
			);
		default:
			return (
				<pattern height="22" id={id} patternUnits="userSpaceOnUse" width="22">
					<rect fill="var(--sd-paper)" height="22" width="22" />
					<path
						d="M3 5 L7 6 M14 15 L18 14 M9 19 L12 18"
						stroke="var(--sd-paper-shade)"
						strokeLinecap="round"
						strokeWidth="1"
					/>
				</pattern>
			);
	}
}

/** A small square swatch of a paper, for the paper picker. */
export function PaperSwatch({
	paper,
	className,
}: {
	paper: SantaPaper;
	className?: string;
}) {
	const id = `sd-swatch-${useId().replaceAll(":", "")}`;
	return (
		<svg aria-hidden="true" className={className} viewBox="0 0 48 48">
			<defs>
				<PaperPattern id={id} paper={paper} />
			</defs>
			<rect fill={`url(#${id})`} height="48" rx="8" width="48" />
			<path
				d="M24 0 L24 48 M0 24 L48 24"
				stroke="var(--sd-twine)"
				strokeWidth="3"
			/>
		</svg>
	);
}
