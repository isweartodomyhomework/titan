"use client";

import { formatPlay, HOURS } from "@hype/contracts/wardrobe-catalog";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { CheckIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";

import { CreditsIcon } from "@/components/core/currency-icon";
import { HoldButton } from "@/components/core/micro/hold-button";
import { Credits } from "@/components/core/num";
import { tryOn } from "@/components/flair/flair-model";
import { FlairPicture, FlairPreview } from "@/components/flair/flair-preview";
import { CardArt } from "@/components/site/card-art";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";

import type { Perk } from "./plus-perks";
import { siteShopHref } from "./shop-filters";
import { findSiteShopItem, type SiteShopItem } from "./site-shop";
import { useBuySiteItem, useSiteShopOwned } from "./use-site-shop";

const WIDE = "h-11 w-full rounded-full font-bold";

/**
 * Where an owned item is worn: the Site look, the Wardrobe's Cosmetics, or
 * the Titan+ card of the Loadout's Site part.
 */
const LOADOUT_HREF = {
	flair: "/loadout?tab=site#look",
	plus: "/loadout?tab=site#plus",
	wardrobe: "/loadout?tab=cosmetics",
} as const;

/** What Titan+ costs, as the Loadout's Titan+ card says (plus-settings.tsx). */
const PLUS_PRICE = "from US$2.29 / month";

/** A Titan+ perk: its art, what it does and where it is set. */
function PerkPreview({ perk }: { perk: Perk }) {
	return (
		<div className="grid place-items-center gap-3 rounded-lg bg-muted/50 p-6 text-center">
			<CardArt className="size-28 sm:size-28" src={perk.art} />
			<p className="text-muted-foreground text-sm">
				{perk.command
					? `Set it in your Loadout's Site part, or in game with ${perk.command}.`
					: "Set it in your Loadout's Site part."}
			</p>
		</div>
	);
}

/** The Flair on the viewer's own card (tried on), or the Wardrobe's loop. */
function Preview({ item }: { item: SiteShopItem }) {
	const { data: me } = useMe();
	const { flair } = useSiteShopOwned();
	if (item.source === "plus") {
		return <PerkPreview perk={item.perk} />;
	}
	if (item.source === "wardrobe") {
		const w = item.wardrobe;
		return (
			<div className="aspect-[16/10] overflow-hidden rounded-lg bg-[#4a1d19]">
				{w.clip ? (
					<video
						autoPlay
						className="size-full object-cover"
						loop
						muted
						playsInline
						poster={w.image}
						src={w.clip}
					/>
				) : (
					// biome-ignore lint/performance/noImgElement: static stills from public/wardrobe
					<img
						alt=""
						className="size-full object-cover"
						height={600}
						src={w.image}
						width={450}
					/>
				)}
			</div>
		);
	}
	const profile = me?.profile;
	if (profile && flair) {
		return (
			<FlairPreview
				loadout={tryOn(flair.equipped, {
					id: item.flair.id,
					kind: item.flair.kind,
				})}
				self={{
					avatar: profile.avatar,
					name: profile.name,
					nameColor: profile.nameColor,
					steamId: profile.steamId,
				}}
			/>
		);
	}
	return (
		<div className="grid place-items-center rounded-lg bg-muted/50 p-8">
			<span className="w-32">
				<FlairPicture
					item={item.flair}
					kind={item.flair.kind}
					owner={me?.user.steamId ?? ""}
				/>
			</span>
		</div>
	);
}

/**
 * Sign in, owned (with where to wear it), Get Titan+ for a perk, hold to
 * buy, or short of credits.
 */
function BuyAction({ item }: { item: SiteShopItem }) {
	const { data: me } = useMe();
	const { owns } = useSiteShopOwned();
	const buy = useBuySiteItem();
	if (!me) {
		return (
			<SteamSignInButton
				callbackURL={siteShopHref(item.ref)}
				className={WIDE}
				label="Sign in to buy"
				size="lg"
			/>
		);
	}
	if (owns(item)) {
		return (
			<Button
				className={WIDE}
				nativeButton={false}
				render={<Link href={LOADOUT_HREF[item.source]} />}
				variant="secondary"
			>
				<CheckIcon aria-hidden="true" />
				{item.source === "plus"
					? "Yours with Titan+ · set it in your Loadout"
					: "Owned · wear it in your Loadout"}
			</Button>
		);
	}
	if (item.source === "plus") {
		return (
			<Button
				className={WIDE}
				nativeButton={false}
				render={<Link href="/plus" />}
				variant="plus"
			>
				<SparklesIcon aria-hidden="true" />
				Get Titan+
			</Button>
		);
	}
	if (me.balances.credits < item.priceCents) {
		return (
			<Button className={WIDE} disabled variant="secondary">
				Not enough credits
			</Button>
		);
	}
	return (
		<HoldButton
			className={WIDE}
			disabled={buy.isPending}
			onConfirm={() => buy.mutate(item)}
		>
			Hold to buy for <CreditsIcon className="size-4 scale-100" />
			<Credits cents={item.priceCents} />
		</HoldButton>
	);
}

/** Its price in credits (and in play for a Wardrobe item), or Titan+'s. */
function Price({ item }: { item: SiteShopItem }) {
	if (item.source === "plus") {
		return (
			<p className="flex items-center gap-1.5 font-semibold text-lg">
				<SparklesIcon aria-hidden="true" className="size-4" />
				Comes with Titan+
				<span className="font-normal text-muted-foreground text-sm">
					· {PLUS_PRICE}
				</span>
			</p>
		);
	}
	return (
		<p className="flex items-center gap-1.5 font-semibold text-lg">
			<CreditsIcon className="size-4 scale-100" />
			<Credits cents={item.priceCents} unit />
			{item.source === "wardrobe" ? (
				<span className="font-normal text-muted-foreground text-sm">
					· about {formatPlay(HOURS[item.wardrobe.kind])} of play
				</span>
			) : null}
		</p>
	);
}

/**
 * A site look item in the shop: its preview, price and the buy button. Opened
 * from the Site look shelf, a search, or the Loadout's link to the item
 * (`/shop?category=Site+look&look=<ref>`).
 */
export function SiteShopDialog({
	itemRef,
	onClose,
}: {
	itemRef: string | null;
	onClose: () => void;
}) {
	const flags = useFlags();
	const found = findSiteShopItem(itemRef);
	// Wardrobe items only while the Wardrobe is on: its routes answer 404
	// while it is off, so the buy button would fail.
	const item =
		found?.source === "wardrobe" && !flags.wardrobe ? undefined : found;
	return (
		<Dialog
			onOpenChange={(open) => (open ? null : onClose())}
			open={Boolean(item)}
		>
			<DialogContent className="sm:max-w-lg">
				{item ? (
					<>
						<DialogHeader className="text-left">
							<p className="text-muted-foreground text-xs uppercase tracking-wide">
								Site look · {item.kindLabel}
							</p>
							<DialogTitle className="text-xl">{item.name}</DialogTitle>
							<DialogDescription>{item.blurb}</DialogDescription>
						</DialogHeader>
						<Preview item={item} />
						<Price item={item} />
						{/* Pinned to the bottom of the phone drawer (drawer-phone.css). */}
						<DialogFooter>
							<BuyAction item={item} />
						</DialogFooter>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	);
}
