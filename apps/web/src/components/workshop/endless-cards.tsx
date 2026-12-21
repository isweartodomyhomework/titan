"use client";

import type {
	CollectionCard as CollectionCardData,
	CollectionList,
	FavouriteSubmissionList,
} from "@hype/contracts/workshop-social";

import { InfiniteEnd } from "@/components/site/infinite-list";
import { useEndless } from "@/components/site/use-endless";

import { CollectionCard, CollectionGrid } from "./collection-card";
import { SubmissionCard, SubmissionGrid } from "./submission-card";
import type { WorkshopListItem } from "./types";

// Endless card grids of the workshop (#873): the server renders the first
// page, the next pages of the same endpoint load near the end of the grid.

interface EndlessProps<P> {
	/** The first row is at the top of the page: load its images eagerly. */
	eager?: boolean;
	first: P;
	/** This list's page URL without the page, for the plain "Load more" link. */
	href: string;
	/** "Load more {noun}", "That's all 12 {noun}". */
	noun: string;
	/** The API path the server read `first` from. */
	path: string;
	/** The API filters the server sent, without the page. */
	query: Record<string, string>;
}

/** The next numbered page of `href`, so "Load more" works before the script. */
function pageHref(href: string, page: number): string {
	return `${href}${href.includes("?") ? "&" : "?"}page=${page}`;
}

const SKELETON = "h-64 rounded-xl";

export function EndlessCollections({
	first,
	path,
	query,
	href,
	noun,
	eager = true,
}: EndlessProps<CollectionList>) {
	const { items, lastPage, list } = useEndless({
		first,
		key: (card: CollectionCardData) => card.id,
		path,
		query,
		queryKey: ["workshop", path],
	});
	return (
		<div>
			<CollectionGrid>
				{items.map((card, index) => (
					<CollectionCard
						card={card}
						key={card.id}
						priority={eager && index < 4}
					/>
				))}
			</CollectionGrid>
			<InfiniteEnd
				count={items.length}
				nextHref={pageHref(href, (lastPage?.page ?? first.page) + 1)}
				noun={noun}
				query={list}
				skeletonClassName={SKELETON}
			/>
		</div>
	);
}

export function EndlessSubmissions({
	first,
	path,
	query,
	href,
	noun,
	eager = true,
}: EndlessProps<FavouriteSubmissionList>) {
	const { items, lastPage, list } = useEndless({
		first,
		key: (item: WorkshopListItem) => item.id,
		path,
		query,
		queryKey: ["workshop", path],
	});
	return (
		<div>
			<SubmissionGrid>
				{items.map((item, index) => (
					<SubmissionCard
						item={item}
						key={item.id}
						priority={eager && index < 4}
					/>
				))}
			</SubmissionGrid>
			<InfiniteEnd
				count={items.length}
				nextHref={pageHref(href, (lastPage?.page ?? first.page) + 1)}
				noun={noun}
				query={list}
				skeletonClassName={SKELETON}
			/>
		</div>
	);
}
