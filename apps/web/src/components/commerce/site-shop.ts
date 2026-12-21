// Site look items in the shop (#1140): the Flair items sold for credits
// (@hype/contracts/flair-catalog: hats, frames, backdrops, nameplates, name
// styles, banners, profile effects) and the Wardrobe's cosmetics
// (@hype/contracts/wardrobe-catalog: stances, taunts, animated avatars,
// unusual effects). Both catalogues are code and keep their own prices,
// purchase routes and ownership (POST /api/flair/:id/buy and FlairUnlock,
// POST /api/wardrobe/:id/unlock and WardrobeUnlock); the shop only lists them
// on its Site look shelf and in its search, and the Loadout's locked tiles
// link to each entry (siteShopHref in ./shop-filters).
//
// Only items with a price are here. Earned Flair (play time, battle pass,
// achievements, contracts), season rewards, event rewards, birthday hats and
// medals are never sold; the Loadout says how to earn them instead.
//
// The Titan+ perks a player sets in the Loadout's Site part (#933: name
// colour, banner, URL, badge, chat tag, target HUD, trails) are listed too.
// They are not sold one by one or for credits: each comes with Titan+, which
// its dialog links to (/plus). Wallet leather and the page background are
// free to everyone (every leather, and a scene you film in Studio), so they
// are not sold: nobody loses what they have.
import { plainText } from "@hype/contracts/colour-codes";
import {
	FLAIR,
	FLAIR_KIND_LABEL,
	FLAIR_KIND_PLURAL,
	type FlairItem,
	flairPriceCents,
} from "@hype/contracts/flair-catalog";
import {
	KIND_LABEL,
	priceCents,
	WARDROBE,
	type WardrobeItem,
	type WardrobeKind,
} from "@hype/contracts/wardrobe-catalog";

import { GAME_PERKS, type Perk, WEBSITE_PERKS } from "./plus-perks";

interface SiteShopBase {
	blurb: string;
	/** Its kind on the shelf's chips (`hat`, `taunt`, `plus`). */
	group: string;
	id: string;
	/** What it is, in a few words ("Avatar hat", "Taunt loop"). */
	kindLabel: string;
	name: string;
	/** `flair:<id>`, `wardrobe:<id>` or `plus:<id>`: unique across all. */
	ref: string;
}

export type SiteShopItem =
	| (SiteShopBase & {
			flair: FlairItem;
			/** The price the Loadout shows, in credit cents. */
			priceCents: number;
			source: "flair";
	  })
	| (SiteShopBase & {
			priceCents: number;
			source: "wardrobe";
			wardrobe: WardrobeItem;
	  })
	| (SiteShopBase & { perk: Perk; priceCents?: undefined; source: "plus" });

/** An item bought here for credits: Flair or a Wardrobe cosmetic. */
export type BuyableSiteItem = Extract<
	SiteShopItem,
	{ source: "flair" | "wardrobe" }
>;

export const siteShopRef = (source: SiteShopItem["source"], id: string) =>
	`${source}:${id}`;

const fromFlair = (item: FlairItem): SiteShopItem[] => {
	const cents = flairPriceCents(item);
	return cents === null
		? []
		: [
				{
					blurb: item.blurb,
					flair: item,
					group: item.kind,
					id: item.id,
					kindLabel: FLAIR_KIND_LABEL[item.kind],
					name: plainText(item.name),
					priceCents: cents,
					ref: siteShopRef("flair", item.id),
					source: "flair",
				},
			];
};

const fromWardrobe = (item: WardrobeItem): SiteShopItem => ({
	blurb: item.blurb,
	group: item.kind,
	id: item.id,
	kindLabel: KIND_LABEL[item.kind],
	name: item.name,
	priceCents: priceCents(item),
	ref: siteShopRef("wardrobe", item.id),
	source: "wardrobe",
	wardrobe: item,
});

/** The Titan+ perks set in the Loadout's Site part (plus-settings.tsx). */
export const SITE_PERK_TITLES = [
	"Name color",
	"Custom banner",
	"Custom URL",
	"Titan+ badge",
	"Custom tag",
	"Target HUD",
	"Trails+",
] as const;

const PLUS_GROUP = "plus";
const SLUG_JUNK = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-|-$/g;
const slug = (title: string) =>
	title.toLowerCase().replace(SLUG_JUNK, "-").replace(EDGE_DASHES, "");

const fromPerk = (perk: Perk): SiteShopItem => ({
	blurb: perk.description,
	group: PLUS_GROUP,
	id: slug(perk.title),
	kindLabel: "Titan+ perk",
	name: perk.title,
	perk,
	ref: siteShopRef("plus", slug(perk.title)),
	source: "plus",
});

const SITE_PERKS = [...WEBSITE_PERKS, ...GAME_PERKS].filter((perk) =>
	SITE_PERK_TITLES.some((title) => title === perk.title)
);

/**
 * Every site look item in the shop: Flair, then the Wardrobe, then the
 * Titan+ perks, each in catalogue order.
 */
export const SITE_SHOP_ITEMS: readonly SiteShopItem[] = [
	...FLAIR.flatMap(fromFlair),
	...WARDROBE.map(fromWardrobe),
	...SITE_PERKS.map(fromPerk),
];

const WARDROBE_PLURAL: Record<WardrobeKind, string> = {
	avatar: "Animated avatars",
	stance: "Stances",
	taunt: "Taunts",
	unusual: "Unusual effects",
};

/** A chip on the shelf: one kind of item. */
export interface SiteShopGroup {
	id: string;
	label: string;
}

const groupOf = (item: SiteShopItem): SiteShopGroup => {
	if (item.source === "flair") {
		return { id: item.group, label: FLAIR_KIND_PLURAL[item.flair.kind] };
	}
	if (item.source === "wardrobe") {
		return { id: item.group, label: WARDROBE_PLURAL[item.wardrobe.kind] };
	}
	return { id: PLUS_GROUP, label: "Titan+" };
};

/** The kinds among `items`, in the order they first appear. */
export function siteShopGroups(
	items: readonly SiteShopItem[]
): SiteShopGroup[] {
	const seen = new Map<string, SiteShopGroup>();
	for (const item of items) {
		if (!seen.has(item.group)) {
			seen.set(item.group, groupOf(item));
		}
	}
	return [...seen.values()];
}

/**
 * The shelf's chips for `items` and the items of the kind chosen: all of
 * them when none is, or the kind is not among them. With `chips` off (a
 * search outside the shelf) there are no chips and every item shows.
 */
export function pickSiteShopGroup(
	items: SiteShopItem[],
	group: string | null,
	chips = true
): { group: string | null; groups: SiteShopGroup[]; items: SiteShopItem[] } {
	const groups = chips ? siteShopGroups(items) : [];
	const shown = groups.some((g) => g.id === group) ? group : null;
	return {
		group: shown,
		groups,
		items: shown ? items.filter((item) => item.group === shown) : items,
	};
}

const BY_REF = new Map(SITE_SHOP_ITEMS.map((i) => [i.ref, i]));

/** The entry for `ref`, if it is for sale. */
export const findSiteShopItem = (
	ref: string | null | undefined
): SiteShopItem | undefined => (ref ? BY_REF.get(ref) : undefined);

/**
 * The items the shop offers now: the Wardrobe's only while its `wardrobe`
 * flag is on (its routes answer 404 while it is off).
 */
export const siteShopItems = (wardrobe: boolean): readonly SiteShopItem[] =>
	wardrobe
		? SITE_SHOP_ITEMS
		: SITE_SHOP_ITEMS.filter((i) => i.source !== "wardrobe");

const WORDS = /\s+/;

/**
 * Items whose name or kind holds every word of `search` (any case), in
 * `items` order. An empty search keeps them all.
 */
export function searchSiteShop(
	search: string,
	items: readonly SiteShopItem[] = SITE_SHOP_ITEMS
): SiteShopItem[] {
	const words = search.toLowerCase().split(WORDS).filter(Boolean);
	return items.filter((item) => {
		const text = `${item.name} ${item.kindLabel}`.toLowerCase();
		return words.every((word) => text.includes(word));
	});
}
