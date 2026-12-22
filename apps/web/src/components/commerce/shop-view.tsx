"use client";

import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	type InfiniteData,
	keepPreviousData,
	type UseInfiniteQueryResult,
	useInfiniteQuery,
} from "@tanstack/react-query";
import { SearchIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { PhoneFilters } from "@/components/site/phone-filters";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

import { useShopFavourites } from "./favourites";
import { ShopChips, shopSummary } from "./shop-chips";
import {
	DEFAULT_SHOP_FILTERS,
	impliedCategory,
	listsCatalogue,
	SHOP_ORDERS,
	type ShopFilters,
	shopFiltersQuery,
	shopItemsQuery,
} from "./shop-filters";
import { CartButton, ShopGrid } from "./shop-grid";
import { pickSiteShopGroup, searchSiteShop, siteShopItems } from "./site-shop";
import type { Paged, ShopItem } from "./types";

// The item dialog is a chunk of its own, mounted at the first inspect.
const ItemDialog = dynamic(
	() => import("./item-dialog").then((m) => m.ItemDialog),
	{ ssr: false }
);
// Site look items (Flair and Wardrobe, #1140): their tiles and dialog are
// chunks of their own, loaded on the Site look shelf or a search that finds
// one.
const SiteShopShelf = dynamic(
	() => import("./site-shop-shelf").then((m) => m.SiteShopShelf),
	{ ssr: false }
);
const SiteShopDialog = dynamic(
	() => import("./site-shop-dialog").then((m) => m.SiteShopDialog),
	{ ssr: false }
);
const LEADING_QUESTION = /^\?/;

/**
 * Settles the search box 400 ms after the last key: back to page 1, and a
 * first search with no category chosen picks the category it implies.
 */
function useSettledSearch({
	search,
	debounced,
	categoryChosen,
	setCategory,
	setDebounced,
	setPage,
}: {
	search: string;
	debounced: string;
	categoryChosen: { current: boolean };
	setCategory: (category: string) => void;
	setDebounced: (search: string) => void;
	setPage: (page: number) => void;
}) {
	useEffect(() => {
		const next = search.trim();
		if (next === debounced) {
			return;
		}
		const t = setTimeout(() => {
			if (next && !debounced && !categoryChosen.current) {
				setCategory(impliedCategory(next));
			}
			setDebounced(next);
			setPage(1);
		}, 400);
		return () => clearTimeout(t);
	}, [search, debounced, categoryChosen, setCategory, setDebounced, setPage]);
}

/**
 * Keeps the URL in sync so filtered views can be shared and survive Back.
 * The history API, not router.replace: the shop query already fetches the
 * page, and a router navigation would re-run the server page and its
 * catalogue fetch on every filter change (profile-tabs.tsx does the same).
 */
function useShopUrl({
	kind,
	look,
	...filters
}: Omit<ShopFilters, "search"> & {
	debounced: string;
	kind: string | null;
	look: string | null;
}) {
	const pathname = usePathname();
	const { category, debounced, order, page } = filters;
	useEffect(() => {
		const qs = shopFiltersQuery(
			{ category, order, page, search: debounced },
			look,
			kind
		);
		if (qs === window.location.search.replace(LEADING_QUESTION, "")) {
			return;
		}
		window.history.replaceState(
			window.history.state,
			"",
			`${pathname}${qs ? `?${qs}` : ""}`
		);
	}, [category, debounced, kind, look, order, page, pathname]);
}

/** Whether two sets of shop filters ask for the same catalogue page. */
function sameFilters(a: ShopFilters, b: ShopFilters) {
	return (
		a.category === b.category &&
		a.search === b.search &&
		a.order === b.order &&
		a.page === b.page
	);
}

/**
 * The site look items to show: all that match on the Site look shelf, and
 * the ones a search in "Any" finds.
 */
function shownSiteMatches(
	{
		category,
		onShelf,
		search,
	}: { category: string; onShelf: boolean; search: string },
	wardrobe: boolean
) {
	if (onShelf || (search && category === "Any")) {
		return searchSiteShop(search, siteShopItems(wardrobe));
	}
	return [];
}

/**
 * Endless scroll (#873): `page` is where the list starts (1 unless an old
 * numbered link or the no-script "Load more" asked for a later one); the
 * pages after it load as the list end nears the screen.
 */
function useShopList({
	category,
	initialData,
	onShelf,
	order,
	page,
	search,
}: {
	category: string;
	initialData: Paged<ShopItem> | undefined;
	onShelf: boolean;
	order: ShopFilters["order"];
	page: number;
	search: string;
}) {
	const list = useInfiniteQuery({
		enabled: !onShelf,
		getNextPageParam: nextPageParam,
		initialData: initialData
			? { pageParams: [page], pages: [initialData] }
			: undefined,
		initialPageParam: page,
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			api.get<Paged<ShopItem>>(
				"/api/commerce/shop/items",
				shopItemsQuery({ category, order, page: Number(pageParam), search })
			),
		queryKey: ["commerce", "shop", "list", category, search, order, page],
		// `initialData` is optional: the result can still be pending.
	}) as UseInfiniteQueryResult<InfiniteData<Paged<ShopItem>>>;
	const pages = list.data?.pages;
	const data = pages
		? {
				items: uniqueItems(pages, (item) => item.id),
				total: pages[0]?.total ?? 0,
			}
		: undefined;
	return {
		data,
		lastPage: pages?.at(-1)?.page ?? page,
		list,
	};
}

/** shop.php + load_shop_items.php + load_categories.php. */
export function ShopView({
	initialFilters = DEFAULT_SHOP_FILTERS,
	initialData,
	initialKind = null,
	initialLook = null,
}: {
	initialFilters?: ShopFilters;
	/** The kind the Site look shelf opens on (`?kind=hat`). */
	initialKind?: string | null;
	/** The site look item the URL opens (`?look=flair:hat-party`). */
	initialLook?: string | null;
	/**
	 * Catalogue page for `initialFilters`, fetched by the server page: the
	 * grid (and the LCP image) is in the first HTML instead of waiting for
	 * hydration and a browser request.
	 */
	initialData?: Paged<ShopItem>;
}) {
	const { data: me } = useMe();
	const pathname = usePathname();
	const [category, setCategory] = useState(initialFilters.category);
	// A category the player chose (in the URL or a chip) stays when they
	// search; otherwise a search looks through every category.
	const categoryChosen = useRef(
		initialFilters.category !== DEFAULT_SHOP_FILTERS.category
	);
	const [search, setSearch] = useState(initialFilters.search);
	const [debounced, setDebounced] = useState(initialFilters.search);
	const [order, setOrder] = useState(initialFilters.order);
	const [page, setPage] = useState(initialFilters.page);
	const [inspect, setInspect] = useState<string | null>(null);
	const [look, setLook] = useState(initialLook);
	const [kind, setKind] = useState(initialKind);
	const looked = useOpenedOnce(look !== null);
	const flags = useFlags();
	const inspected = useOpenedOnce(inspect !== null);
	const [favouritesOnly, setFavouritesOnly] = useState(false);
	const favourites = useShopFavourites();

	useSettledSearch({
		categoryChosen,
		debounced,
		search,
		setCategory,
		setDebounced,
		setPage,
	});
	useShopUrl({ category, debounced, kind, look, order, page });

	// The Site look shelf lists the site's own items, not the catalogue's; a
	// search in "Any" shows the site look items it finds above the rest.
	const onShelf = !listsCatalogue({ category });
	const siteFound = favouritesOnly
		? []
		: shownSiteMatches(
				{ category, onShelf, search: debounced },
				flags.wardrobe
			);
	// The shelf's kind chips (#933), on the Site look shelf only.
	const shelf = pickSiteShopGroup(siteFound, kind, onShelf);
	const siteMatches = shelf.items;
	const isInitialView = sameFilters(initialFilters, {
		category,
		order,
		page,
		search: debounced,
	});
	const { data, lastPage, list } = useShopList({
		category,
		initialData: isInitialView ? initialData : undefined,
		onShelf,
		order,
		page,
		search: debounced,
	});

	const shownState = favouritesOnly
		? {
				data: favourites.data?.items,
				error: favourites.error,
				loading: favourites.isPending,
				retry: () => favourites.refetch(),
			}
		: {
				data: data?.items,
				error: list.error,
				loading: list.isPending,
				retry: () => list.refetch(),
			};

	const shelfOnly = onShelf && !favouritesOnly;
	const chipProps = {
		category,
		favouriteCount: favourites.data?.itemIds.length ?? null,
		favouritesOnly,
		onCategory: (c: string) => {
			categoryChosen.current = true;
			setCategory(c);
			setPage(1);
			setFavouritesOnly(false);
			setKind(null);
		},
		onFavourites: () => setFavouritesOnly((on) => !on),
		signedIn: Boolean(me),
	};

	return (
		<PageContainer className="max-w-7xl">
			<PageHeader
				actions={<CartButton />}
				description="Buy cosmetics, consumables and more with credits."
				title="Shop"
			/>
			<div className="space-y-3">
				<div className="relative">
					<SearchIcon className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
					<Input
						aria-label="Search items"
						className="h-10 pl-9"
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search items…"
						value={search}
					/>
				</div>
				<div className="hidden md:block">
					<ShopChips {...chipProps} />
				</div>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<PhoneFilters
						active={Number(
							favouritesOnly || category !== DEFAULT_SHOP_FILTERS.category
						)}
						onClear={() => {
							categoryChosen.current = false;
							setCategory(DEFAULT_SHOP_FILTERS.category);
							setPage(1);
							setFavouritesOnly(false);
						}}
						showLabel="Show items"
					>
						<ShopChips {...chipProps} wrap />
					</PhoneFilters>
					<p className="text-muted-foreground text-sm max-md:order-last max-md:w-full">
						{shopSummary({
							category,
							favouritesOnly,
							search: debounced,
							total: shelfOnly ? siteMatches.length : (data?.total ?? null),
						})}
					</p>
					{onShelf ? null : (
						<OptionSelect
							aria-label="Sort items"
							className="h-7 w-44"
							onValueChange={(v) => {
								setOrder(v);
								setPage(1);
							}}
							options={SHOP_ORDERS}
							value={order}
						/>
					)}
				</div>
				{siteMatches.length > 0 ? (
					<SiteShopShelf
						group={shelf.group}
						groups={shelf.groups}
						heading={onShelf ? undefined : "Site look"}
						items={siteMatches}
						onGroup={setKind}
						onOpen={setLook}
					/>
				) : null}
				{shelfOnly && siteMatches.length === 0 ? (
					<Empty className="border border-dashed">
						<EmptyHeader>
							<EmptyTitle>No items found</EmptyTitle>
							<EmptyDescription>
								No site look item matches “{debounced}”.
							</EmptyDescription>
						</EmptyHeader>
					</Empty>
				) : null}
				{shelfOnly ? null : (
					<ShopGrid
						faded={list.isPlaceholderData && !favouritesOnly}
						favouritesOnly={favouritesOnly}
						onInspect={setInspect}
						siteMatches={siteMatches.length > 0}
						state={shownState}
					/>
				)}
				{favouritesOnly || onShelf || !data ? null : (
					<InfiniteEnd
						count={data.items.length}
						nextHref={`${pathname}?${shopFiltersQuery({
							category,
							order,
							page: lastPage + 1,
							search: debounced,
						})}`}
						query={list}
						skeletonClassName="h-48 rounded-xl"
					/>
				)}
			</div>
			{inspected ? (
				<ItemDialog
					itemId={inspect}
					onOpenChange={(open) => {
						if (!open) {
							setInspect(null);
						}
					}}
					onSelect={setInspect}
				/>
			) : null}
			{looked ? (
				<SiteShopDialog itemRef={look} onClose={() => setLook(null)} />
			) : null}
		</PageContainer>
	);
}
