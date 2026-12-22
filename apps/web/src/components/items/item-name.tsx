import { cn } from "@hype/ui/lib/utils";

import { ColouredText, plainText } from "@/components/name-tags/coloured-text";

/**
 * Lets text break inside a long unbroken word (a player-chosen name such as
 * "Name Tag: SLAAAAAAAAAAAAAAAA") instead of running out of its box, and lets
 * a flex item holding it shrink. For headings and dialog titles that show the
 * whole name (#1305).
 */
export const NAME_WRAP = "min-w-0 wrap-anywhere";

const CLAMP = {
	1: "block truncate",
	2: "line-clamp-2",
	3: "line-clamp-3",
} as const;

/**
 * An item name as written (colour codes drawn as colours) that never runs
 * out of its card. `lines` clamps it with "…"; the whole name is then in the
 * hover title, and the card's own dialog or page shows it in full on tap.
 * Without `lines` it wraps over as many lines as it needs.
 */
export function ItemName({
	name,
	lines,
	className,
}: {
	name: string | null | undefined;
	lines?: keyof typeof CLAMP;
	className?: string;
}) {
	return (
		<span
			className={cn(NAME_WRAP, lines ? CLAMP[lines] : null, className)}
			title={lines ? plainText(name) : undefined}
		>
			<ColouredText text={name} />
		</span>
	);
}
