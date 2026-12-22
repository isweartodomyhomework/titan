"use client";

import {
	InfiniteEnd,
	type InfiniteState,
} from "@/components/site/infinite-list";

/**
 * The end of the backpack grid: the site's endless list end (#873). The next
 * page loads as this comes near the screen, with skeleton tiles; the button
 * stays for keyboards and as the fallback; Back comes back to the same spot.
 * Not after a failed load: the retry waits for a click instead of looping.
 */
export function LoadMoreItems({ query }: { query: InfiniteState }) {
	return (
		<InfiniteEnd
			className="mt-6"
			query={query}
			restoreId="backpack"
			skeletonClassName="h-32 rounded-xl"
		/>
	);
}
