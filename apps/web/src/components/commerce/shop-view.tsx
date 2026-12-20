"use client";

import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import {
	keepPreviousData,
	type UseQueryResult,
	useQuery,
} from "@tanstack/react-query";
import { SearchIcon, ShoppingCartIcon } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CreditsIcon } from "@/components/core/currency-icon";
import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { Credits } from "@/components/core/num";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { PhoneFilters } from "@/components/site/phone-filters";
import { QueryView } from "@/components/site/query-state";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import { SAMPLE_SHOP_ITEMS } from "./commerce-sample";
import { FavouriteButton, useShopFavourites } from "./favourites";
import { useAddToCart, useCart } from "./hooks";
import { ItemCard } from "./item-card";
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
import { searchSiteShop, siteShopItems } from "./site-shop";
import type { Paged, ShopItem } from "./types";

/**
 * Tiles whose art loads first (eager, high priority, preloaded): the phone's
 * first row and the likely LCP. The rest of the grid loads lazily: six
 * preloaded pictures held the phone's first paint back by seconds.
 */
const FIRST_ROW = 2;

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

/** shop.php + load_shop_items.php + load_categories.php. */
export function ShopView({
	initialFilters = DEFAULT_SHOP_FILTERS,
	initialData,
	initialLook = null,
}: {
	initialFilters?: ShopFilters;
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
	const { data: cart } = useCart();
	const addToCart = useAddToCart();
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
	const looked = useOpenedOnce(look !== null);
	const flags = useFlags();
	const inspected = useOpenedOnce(inspect !== null);
	const [favouritesOnly, setFavouritesOnly] = useState(false);
	const favourites = useShopFavourites();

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
	}, [search, debounced]);

	// Keep the URL in sync so filtered views can be shared and survive Back.
	// The history API, not router.replace: the query below already fetches
	// the page, and a router navigation would re-run the server page and its
	// catalogue fetch on every filter change (profile-tabs.tsx does the same).
	useEffect(() => {
		const qs = shopFiltersQuery(
			{ category, order, page, search: debounced },
			look
		);
		if (qs === window.location.search.replace(LEADING_QUESTION, "")) {
			return;
		}
		window.history.replaceState(
			window.history.state,
			"",
			`${pathname}${qs ? `?${qs}` : ""}`
		);
	}, [category, debounced, look, order, page, pathname]);

	// The Site look shelf lists the site's own items, not the catalogue's; a
	// search in "Any" shows the site look items it finds above the rest.
	const onShelf = !listsCatalogue({ category });
	const siteMatches =
		!favouritesOnly && (onShelf || (debounced && category === "Any"))
			? searchSiteShop(debounced, siteShopItems(flags.wardrobe))
			: [];

	const isInitialView =
		category === initialFilters.category &&
		debounced === initialFilters.search &&
		order === initialFilters.order &&
		page === initialFilters.page;
	const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
		enabled: !onShelf,
		initialData: isInitialView ? initialData : undefined,
		placeholderData: keepPreviousData,
		queryFn: () =>
			api.get<Paged<ShopItem>>(
				"/api/commerce/shop/items",
				shopItemsQuery({ category, order, page, search: debounced })
			),
		queryKey: ["commerce", "shop", category, debounced, order, page],
		// `initialData` is optional: the result can still be pending.
	}) as UseQueryResult<Paged<ShopItem>>;

	const credits = me?.balances.credits ?? 0;
	const shownState = favouritesOnly
		? {
				data: favourites.data?.items,
				error: favourites.error,
				loading: favourites.isPending,
				retry: () => favourites.refetch(),
			}
		: { data: data?.items, error, loading: isPending, retry: () => refetch() };

	const chipProps = {
		category,
		favouriteCount: favourites.data?.itemIds.length ?? null,
		favouritesOnly,
		onCategory: (c: string) => {
			categoryChosen.current = true;
			setCategory(c);
			setPage(1);
			setFavouritesOnly(false);
		},
		onFavourites: () => setFavouritesOnly((on) => !on),
		signedIn: Boolean(me),
	};

	return (
		<PageContainer className="max-w-7xl">
			<PageHeader
				actions={
					me ? (
						<Button
							nativeButton={false}
							render={<Link href="/cart" />}
							variant="outline"
						>
							<ShoppingCartIcon />
							Cart ({cart?.count ?? 0})
						</Button>
					) : null
				}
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
						active={
							favouritesOnly || category !== DEFAULT_SHOP_FILTERS.category
								? 1
								: 0
						}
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
							total:
								onShelf && !favouritesOnly
									? siteMatches.length
									: (data?.total ?? null),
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
						heading={onShelf ? undefined : "Site look"}
						items={siteMatches}
						onOpen={setLook}
					/>
				) : null}
				{onShelf && !favouritesOnly ? (
					siteMatches.length === 0 ? (
						<Empty className="border border-dashed">
							<EmptyHeader>
								<EmptyTitle>No items found</EmptyTitle>
								<EmptyDescription>
									No site look item matches “{debounced}”.
								</EmptyDescription>
							</EmptyHeader>
						</Empty>
					) : null
				) : (
					<QueryView
						data={shownState.data}
						empty={
							<Empty className="border border-dashed">
								<EmptyHeader>
									<EmptyTitle>
										{favouritesOnly ? "No favourites yet" : "No items found"}
									</EmptyTitle>
									<EmptyDescription>
										{favouritesOnly
											? "Tap the heart on any shop item to keep it here."
											: siteMatches.length > 0
												? "No other shop item matches your search."
												: "No items found of this item type."}
									</EmptyDescription>
								</EmptyHeader>
							</Empty>
						}
						error={shownState.error}
						errorTitle="Couldn't load the shop"
						isEmpty={(shown) => shown.length === 0}
						label="Loading the shop"
						loading={shownState.loading}
						onRetry={shownState.retry}
						sample={SAMPLE_SHOP_ITEMS}
					>
						{(shown) => (
							<div
								className={cn(
									"grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6",
									isPlaceholderData && !favouritesOnly && "opacity-60"
								)}
							>
								{shown.map((item, index) => (
									<ItemCard
										corner={
											<FavouriteButton
												className="bg-background/70 backdrop-blur-sm"
												itemId={item.id}
											/>
										}
										footer={
											me ? (
												<Button
													className="w-full"
													disabled={
														credits < item.salePrice || addToCart.isPending
													}
													onClick={() => addToCart.mutate(item.id)}
													size="sm"
													variant="secondary"
												>
													<ShoppingCartIcon />
													<CreditsIcon className="size-3.5" />
													<Credits cents={item.salePrice} />
													<span className="sr-only"> credits</span>
												</Button>
											) : (
												<Button
													className="w-full"
													nativeButton={false}
													render={<a href={steamSignInUrl("/shop")} />}
													size="sm"
													variant="outline"
												>
													Sign in ·
													<CreditsIcon className="size-3.5" />
													<Credits cents={item.salePrice} />
													<span className="sr-only"> credits</span>
												</Button>
											)
										}
										item={item}
										key={item.id}
										onInspect={() => setInspect(item.id)}
										priority={index < FIRST_ROW}
									/>
								))}
							</div>
						)}
					</QueryView>
				)}
				{!(favouritesOnly || onShelf) && data && data.pages > 1 ? (
					<div className="flex items-center justify-center gap-2 pt-2">
						<Button
							disabled={page <= 1}
							onClick={() => setPage((p) => p - 1)}
							size="sm"
							variant="outline"
						>
							Previous
						</Button>
						<span className="text-muted-foreground text-xs tabular-nums">
							Page {data.page} of {data.pages}
						</span>
						<Button
							disabled={page >= data.pages}
							onClick={() => setPage((p) => p + 1)}
							size="sm"
							variant="outline"
						>
							Next
						</Button>
					</div>
				) : null}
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
