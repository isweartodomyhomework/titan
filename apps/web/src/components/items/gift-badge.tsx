// The gift badge (#1053): a copy that came as a gift, a giveaway prize or a
// staff grant carries it on its tile, in its hover card and on its item
// page. The drops feed (#1061) can use the same glyph. Drawn in code.
import type { ItemGiftView } from "@hype/contracts/item-origin";
import { cn } from "@hype/ui/lib/utils";

import { giftLine } from "./gift-line";

/**
 * A wrapped box with a bow, in `currentColor`. The gap down the middle is
 * the ribbon, so the glyph reads on any background at 12px.
 */
export function GiftGlyph({ className }: { className?: string }) {
	return (
		<svg
			aria-hidden="true"
			className={cn("size-3 shrink-0", className)}
			fill="currentColor"
			viewBox="0 0 16 16"
		>
			<path d="M8 5.2C7 2.6 4.4 1.9 4.1 3.4c-.2 1 .9 1.7 3.9 1.8Zm0 0c1-2.6 3.6-3.3 3.9-1.8.2 1-.9 1.7-3.9 1.8Z" />
			<rect height="3" rx="0.8" width="5.6" x="1.4" y="5.6" />
			<rect height="3" rx="0.8" width="5.6" x="9" y="5.6" />
			<rect height="5.4" rx="0.8" width="4.6" x="2.4" y="9.4" />
			<rect height="5.4" rx="0.8" width="4.6" x="9" y="9.4" />
		</svg>
	);
}

/** The badge in an item tile's bottom left corner. */
export function GiftBadge({
	gift,
	className,
}: {
	gift: ItemGiftView;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"absolute bottom-0.5 left-0.5 flex size-4 items-center justify-center rounded bg-background/90 text-brand-text",
				className
			)}
			data-gift={gift.kind}
			title={giftLine(gift)}
		>
			<GiftGlyph />
		</span>
	);
}
