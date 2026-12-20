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
import { plainText } from "@hype/contracts/colour-codes";
import {
	FLAIR,
	FLAIR_KIND_LABEL,
	type FlairItem,
	flairPriceCents,
} from "@hype/contracts/flair-catalog";
import {
	KIND_LABEL,
	priceCents,
	WARDROBE,
	type WardrobeItem,
} from "@hype/contracts/wardrobe-catalog";

interface SiteShopBase {
	blurb: string;
	id: string;
	/** What it is, in a few words ("Avatar hat", "Taunt loop"). */
	kindLabel: string;
	name: string;
	/** The price the Loadout shows, in credit cents. */
	priceCents: number;
	/** `flair:<id>` or `wardrobe:<id>`: unique across both catalogues. */
	ref: string;
}

export type SiteShopItem =
	| (SiteShopBase & { flair: FlairItem; source: "flair" })
	| (SiteShopBase & { source: "wardrobe"; wardrobe: WardrobeItem });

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
	id: item.id,
	kindLabel: KIND_LABEL[item.kind],
	name: item.name,
	priceCents: priceCents(item),
	ref: siteShopRef("wardrobe", item.id),
	source: "wardrobe",
	wardrobe: item,
});

/** Every site look item for sale, Flair first, each in catalogue order. */
export const SITE_SHOP_ITEMS: readonly SiteShopItem[] = [
	...FLAIR.flatMap(fromFlair),
	...WARDROBE.map(fromWardrobe),
];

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
		: SITE_SHOP_ITEMS.filter((i) => i.source === "flair");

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
