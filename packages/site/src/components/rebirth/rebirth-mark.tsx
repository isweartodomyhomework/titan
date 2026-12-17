import { rebirthBoost, rebirthMark } from "@hype/contracts/rebirth";
import { cn } from "@hype/ui/lib/utils";

const SIZES = {
	lg: "h-7 rounded-lg px-2 text-base",
	md: "h-5 rounded-md px-1.5 text-xs",
	sm: "h-4 rounded-[5px] px-1 text-[10px]",
} as const;

/** "4 rebirths, 3x career XP". */
export const rebirthWords = (count: number): string =>
	`${count} ${count === 1 ? "rebirth" : "rebirths"}, ${rebirthBoost(count)}x career XP`;

/**
 * The rebirth mark (R1, R2 and so on) that sits before a level, wherever a
 * player's level shows. Nothing for a player without a rebirth, so a list can
 * always pass what the API sent. Its own fill: the same in every theme.
 */
export function RebirthMark({
	className,
	count,
	size = "sm",
}: {
	className?: string;
	count: number | null | undefined;
	size?: keyof typeof SIZES;
}) {
	const mark = rebirthMark(count);
	if (!(mark && count)) {
		return null;
	}
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center justify-center bg-linear-to-br from-red-700 to-orange-700 align-middle font-bold text-white tabular-nums leading-none",
				SIZES[size],
				className
			)}
			title={rebirthWords(count)}
		>
			{mark}
			<span className="sr-only"> ({rebirthWords(count)}) </span>
		</span>
	);
}
