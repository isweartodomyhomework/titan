"use client";

import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { cn } from "@hype/ui/lib/utils";
import { ShoppingCartIcon } from "lucide-react";
import Link from "next/link";

import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { QueryView } from "@/components/site/query-state";
import { useMe } from "@/hooks/use-me";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import { SAMPLE_SHOP_ITEMS } from "./commerce-sample";
import { FavouriteButton } from "./favourites";
import { useAddToCart, useCart } from "./hooks";
import { ItemCard } from "./item-card";
import type { ShopItem } from "./types";

/**
 * Tiles whose art loads first (eager, high priority, preloaded): the phone's
 * first row and the likely LCP. The rest of the grid loads lazily: six
 * preloaded pictures held the phone's first paint back by seconds.
 */
const FIRST_ROW = 2;

/** What the empty grid says. */
function emptyText(favouritesOnly: boolean, siteMatches: boolean) {
	if (favouritesOnly) {
		return "Tap the heart on any shop item to keep it here.";
	}
	return siteMatches
		? "No other shop item matches your search."
		: "No items found of this item type.";
}

/** A tile's button: add to the cart, or sign in first. */
function TileFooter({ item }: { item: ShopItem }) {
	const { data: me } = useMe();
	const addToCart = useAddToCart();
	if (!me) {
		return (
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
		);
	}
	return (
		<Button
			className="w-full"
			disabled={me.balances.credits < item.salePrice || addToCart.isPending}
			onClick={() => addToCart.mutate(item.id)}
			size="sm"
			variant="secondary"
		>
			<ShoppingCartIcon />
			<CreditsIcon className="size-3.5" />
			<Credits cents={item.salePrice} />
			<span className="sr-only"> credits</span>
		</Button>
	);
}

/** The catalogue grid (or the favourites), with its loading and empty states. */
export function ShopGrid({
	state,
	favouritesOnly,
	siteMatches,
	faded,
	onInspect,
}: {
	state: {
		data: ShopItem[] | undefined;
		error: unknown;
		loading: boolean;
		retry: () => void;
	};
	favouritesOnly: boolean;
	/** Site look items matched the search above the grid. */
	siteMatches: boolean;
	/** The previous page shows while the next one loads. */
	faded: boolean;
	onInspect: (itemId: string) => void;
}) {
	return (
		<QueryView
			data={state.data}
			empty={
				<Empty className="border border-dashed">
					<EmptyHeader>
						<EmptyTitle>
							{favouritesOnly ? "No favourites yet" : "No items found"}
						</EmptyTitle>
						<EmptyDescription>
							{emptyText(favouritesOnly, siteMatches)}
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			}
			error={state.error}
			errorTitle="Couldn't load the shop"
			isEmpty={(shown) => shown.length === 0}
			label="Loading the shop"
			loading={state.loading}
			onRetry={state.retry}
			sample={SAMPLE_SHOP_ITEMS}
		>
			{(shown) => (
				<div
					className={cn(
						"grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6",
						faded && "opacity-60"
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
							footer={<TileFooter item={item} />}
							item={item}
							key={item.id}
							onInspect={() => onInspect(item.id)}
							priority={index < FIRST_ROW}
						/>
					))}
				</div>
			)}
		</QueryView>
	);
}

/** The header's Cart button, signed in. */
export function CartButton() {
	const { data: me } = useMe();
	const { data: cart } = useCart();
	if (!me) {
		return null;
	}
	return (
		<Button
			nativeButton={false}
			render={<Link href="/cart" />}
			variant="outline"
		>
			<ShoppingCartIcon />
			Cart ({cart?.count ?? 0})
		</Button>
	);
}

/** Previous, "Page n of m" and Next under a catalogue of more than a page. */
export function ShopPager({
	page,
	pages,
	shown,
	onPage,
}: {
	/** The page asked for. */
	page: number;
	pages: number;
	/** The page the grid shows now. */
	shown: number;
	onPage: (page: number) => void;
}) {
	if (pages <= 1) {
		return null;
	}
	return (
		<div className="flex items-center justify-center gap-2 pt-2">
			<Button
				disabled={page <= 1}
				onClick={() => onPage(page - 1)}
				size="sm"
				variant="outline"
			>
				Previous
			</Button>
			<span className="text-muted-foreground text-xs tabular-nums">
				Page {shown} of {pages}
			</span>
			<Button
				disabled={page >= pages}
				onClick={() => onPage(page + 1)}
				size="sm"
				variant="outline"
			>
				Next
			</Button>
		</div>
	);
}
