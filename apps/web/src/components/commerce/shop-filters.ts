// Shop catalogue filters <-> URL search params (shared by the server page and
// the client view, so filtered views can be shared and survive Back).
import { storedItemType } from "@hype/contracts/item-type-names";

export const SHOP_ORDERS = [
	{ label: "Name (A–Z)", value: "1" },
	{ label: "Name (Z–A)", value: "2" },
	{ label: "Newest first", value: "3" },
	{ label: "Oldest first", value: "4" },
	{ label: "Highest price", value: "5" },
	{ label: "Lowest price", value: "6" },
	{ label: "Highest rarity", value: "7" },
	{ label: "Lowest rarity", value: "8" },
] as const;

export const SHOP_CATEGORIES = [
	"Any",
	"Miscellaneous",
	"Passive",
	"Consumable",
	"Battle Call",
	"Death Cry",
	"Medic Cry",
	"Name Tag",
	"Limited Name Tag",
	"Signature Name Tag",
	"Chat Dye",
	"Name Dye",
	"Ubercharge Reaction",
	"Taunt Reaction",
	"Charge Reaction",
	"Emote",
	"REM",
	"Trail",
	"Dispenser Theme",
	"Weapon",
	"Trading Card",
	"Chest",
	"Battle Pass",
	"Badge",
	"Event Coin",
	"Trash",
	"Prefix Divider",
	"Hud Title",
	"Join Message",
	"Join Team Message",
	"Leave Message",
	"Death Card",
	"Spectator Tag",
	"Dead Tag",
	"Chat Bubble",
] as const;

/**
 * The shop's shelf of site look items (./site-shop): Flair and Wardrobe
 * items, sold from their own code catalogues, not a database item type. The
 * catalogue API never sees it.
 */
export const SITE_LOOK_CATEGORY = "Site look";

const isCategory = (c: string | undefined): c is string =>
	c === SITE_LOOK_CATEGORY || SHOP_CATEGORIES.some((s) => s === c);

/** True when `filters` list database items (`GET /api/commerce/shop/items`). */
export const listsCatalogue = (filters: Pick<ShopFilters, "category">) =>
	filters.category !== SITE_LOOK_CATEGORY;

/**
 * The shop entry of one site look item (`flair:hat-party`,
 * `wardrobe:taunt-kazotsky`): the Site look shelf with that item open. The
 * Loadout's locked tiles link here.
 */
export const siteShopHref = (ref: string): string =>
	`/shop?${new URLSearchParams({ category: SITE_LOOK_CATEGORY, look: ref })}`;

/** The Site look shelf itself. */
const SHELF_QUERY = new URLSearchParams({ category: SITE_LOOK_CATEGORY });
export const SITE_SHELF_HREF = `/shop?${SHELF_QUERY}`;

export interface ShopFilters {
	category: string;
	order: string;
	page: number;
	search: string;
}

export const DEFAULT_SHOP_FILTERS: ShopFilters = {
	category: "Consumable",
	order: "1",
	page: 1,
	search: "",
};

type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) =>
	Array.isArray(v) ? v[0] : v;

/** The site look item a shop URL opens (`?look=`), or null. */
export const lookParam = (params: SearchParams): string | null =>
	first(params.look)?.slice(0, 80) || null;

/** The kind the Site look shelf shows (`?kind=hat`, #933), or null for all. */
export const kindParam = (params: SearchParams): string | null =>
	first(params.kind)?.slice(0, 40) || null;

/** Read filters from the page's search params (invalid values → defaults). */
export function parseShopFilters(params: SearchParams): ShopFilters {
	// "?category=Battle Cry" (the name players see) means "Battle Call".
	const raw = first(params.category);
	const category = raw === undefined ? raw : storedItemType(raw);
	const order = first(params.order);
	const page = Number(first(params.page));
	const search = (first(params.q) ?? "").slice(0, 100);
	let fallback = impliedCategory(search);
	if (lookParam(params)) {
		fallback = SITE_LOOK_CATEGORY;
	}
	return {
		category: isCategory(category) ? category : fallback,
		order: SHOP_ORDERS.some((o) => o.value === order)
			? (order as string)
			: DEFAULT_SHOP_FILTERS.order,
		page:
			Number.isInteger(page) && page >= 1 && page <= 10_000
				? page
				: DEFAULT_SHOP_FILTERS.page,
		search,
	};
}

/**
 * The category a URL without one means: a search looks through every
 * category (#646: a new item must be found by name from the shop's first
 * view); browsing without a search opens on the default.
 */
export function impliedCategory(search: string): string {
	return search ? "Any" : DEFAULT_SHOP_FILTERS.category;
}

/**
 * Query string for `filters`, leaving defaults out ("" when all default),
 * the open site look item (`look`) when there is one, and the kind the Site
 * look shelf shows (`kind`, only on the shelf).
 */
export function shopFiltersQuery(
	filters: ShopFilters,
	look: string | null = null,
	kind: string | null = null
): string {
	const qs = new URLSearchParams();
	if (filters.category !== impliedCategory(filters.search)) {
		qs.set("category", filters.category);
	}
	if (filters.search) {
		qs.set("q", filters.search);
	}
	if (filters.order !== DEFAULT_SHOP_FILTERS.order) {
		qs.set("order", filters.order);
	}
	if (filters.page !== 1) {
		qs.set("page", String(filters.page));
	}
	if (look) {
		qs.set("look", look);
	}
	if (kind && !listsCatalogue(filters)) {
		qs.set("kind", kind);
	}
	return qs.toString();
}

/** Catalogue page size (legacy load_shop_items.php showed 48). */
export const SHOP_PAGE_SIZE = 48;

/**
 * Query for `GET /api/commerce/shop/items` — the same on the server page
 * (first page) and in the client view, so the server's response is the
 * client query's initial data.
 */
export const shopItemsQuery = (filters: ShopFilters) => ({
	category: filters.category,
	limit: SHOP_PAGE_SIZE,
	order: filters.order,
	page: filters.page,
	search: filters.search,
});
