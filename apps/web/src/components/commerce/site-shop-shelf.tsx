"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";

import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { FlairPicture } from "@/components/flair/flair-preview";
import { itemFrame } from "@/components/items/item-image";
import { useMe } from "@/hooks/use-me";

import type { SiteShopItem } from "./site-shop";
import { useSiteShopOwned } from "./use-site-shop";

/** Its picture: the Flair art drawn in CSS, or the Wardrobe still. */
export function SitePicture({
	item,
	owner,
	large = false,
}: {
	item: SiteShopItem;
	/** SteamID64 the Flair art is drawn for (the viewer's, or ""). */
	owner: string;
	large?: boolean;
}) {
	if (item.source === "flair") {
		return (
			<span className={cn("block w-full", large && "scale-150")}>
				<FlairPicture item={item.flair} kind={item.flair.kind} owner={owner} />
			</span>
		);
	}
	return (
		// biome-ignore lint/performance/noImgElement: static stills from public/wardrobe
		<img
			alt=""
			className="size-full object-cover"
			height={large ? 400 : 160}
			loading="lazy"
			src={item.wardrobe.image}
			width={large ? 300 : 120}
		/>
	);
}

function SiteCard({
	item,
	owned,
	owner,
	onOpen,
}: {
	item: SiteShopItem;
	owned: boolean;
	owner: string;
	onOpen: () => void;
}) {
	return (
		<div
			className="item-frame group relative flex flex-col gap-2 rounded-lg bg-card p-2"
			{...itemFrame(item.source === "flair" ? item.flair.quality : null)}
		>
			<button
				aria-label={`${item.name}, ${item.kindLabel}`}
				className="flex flex-col gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
				onClick={onOpen}
				type="button"
			>
				<span
					className={cn(
						"grid aspect-square place-items-center overflow-hidden rounded-md",
						item.source === "flair" ? "bg-muted/50 p-3" : "bg-[#4a1d19]"
					)}
				>
					<SitePicture item={item} owner={owner} />
				</span>
				<span className="block min-w-0 space-y-0.5 px-0.5">
					<span className="block truncate font-medium text-sm">
						{item.name}
					</span>
					<span className="block truncate text-muted-foreground text-xs">
						{item.kindLabel}
					</span>
				</span>
			</button>
			<div className="mt-auto">
				<Button
					className="w-full"
					onClick={onOpen}
					size="sm"
					variant={owned ? "outline" : "secondary"}
				>
					{owned ? (
						<>
							<CheckIcon aria-hidden="true" />
							Owned
						</>
					) : (
						<>
							<CreditsIcon className="size-3.5" />
							<Credits cents={item.priceCents} />
							<span className="sr-only"> credits</span>
						</>
					)}
				</Button>
			</div>
		</div>
	);
}

/**
 * Site look items as shop tiles: the whole Site look shelf, or the matches
 * of a search above the catalogue's own results (`heading` set).
 */
export function SiteShopShelf({
	items,
	heading,
	onOpen,
}: {
	items: readonly SiteShopItem[];
	heading?: string;
	onOpen: (ref: string) => void;
}) {
	const { data: me } = useMe();
	const { owns } = useSiteShopOwned();
	const owner = me?.user.steamId ?? me?.profile?.steamId ?? "";
	return (
		<section aria-label={heading ?? "Site look"} className="space-y-2">
			{heading ? (
				<h2 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
					{heading}
				</h2>
			) : null}
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
				{items.map((item) => (
					<SiteCard
						item={item}
						key={item.ref}
						onOpen={() => onOpen(item.ref)}
						owned={owns(item)}
						owner={owner}
					/>
				))}
			</div>
		</section>
	);
}
