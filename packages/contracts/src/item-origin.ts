// Where an owned copy came from when somebody gave it (#1053): a gift (the
// shop's Gift button, a supply order for someone else, Secret Santa, a
// birthday gift, another player's Basket of Eggs or Stack of Chests, #1106),
// a giveaway prize or a staff grant. The server keeps it on the copy
// (InventoryItem.origin) and it travels with the copy like its serial:
// through trades, the market, game holds and parcels. The drops feed (#1061) reads the same kinds.
// zod-free: item tiles import the labels.

/** What kind of giving brought the copy to its owner. */
export const ITEM_GIFT_KINDS = ["gift", "giveaway", "staff-grant"] as const;
export type ItemGiftKind = (typeof ITEM_GIFT_KINDS)[number];

/** How it was given: the detail of a kind. */
export const ITEM_GIFT_VIAS = [
	"shop",
	"secret-santa",
	"birthday",
	"giveaway",
	"staff",
	"supply",
	"basket-of-eggs",
	"stack-of-chests",
	/** Unwrapped from a Gift Wrap present (#1351). */
	"gift_wrap",
	/** Launched with a Giftapult in game (#276, #1351). */
	"giftapult",
] as const;
export type ItemGiftVia = (typeof ITEM_GIFT_VIAS)[number];

/** The giver as a tile or a hover card names them. */
export interface ItemGiver {
	/** Avatar URL ("" when none). */
	avatar: string;
	name: string;
	nameColor: string;
	/** Links to the giver's profile; null when unknown. */
	steamId: string | null;
}

/**
 * The origin of a copy as the API sends it. `giver` is null for a staff
 * grant, when the giver's profile or inventory is private (the badge stays)
 * and when the giver is not known (copies older than the item history).
 */
export interface ItemGiftView {
	/** When the copy was given (ISO). */
	at: string;
	giver: ItemGiver | null;
	kind: ItemGiftKind;
	via: ItemGiftVia | null;
}

const GIFT_LEADS: Record<ItemGiftKind, string> = {
	gift: "Gift",
	giveaway: "Giveaway prize",
	"staff-grant": "Staff grant",
};

/** "Gift", "Giveaway prize", "Staff grant". */
export const giftLead = (kind: ItemGiftKind): string => GIFT_LEADS[kind];

/**
 * "Gift from <name>", "Giveaway prize from <host>", "Staff grant" (a staff
 * grant never names the staff member). Without a giver, the lead alone.
 */
export function giftTitle(gift: Pick<ItemGiftView, "giver" | "kind">): string {
	const lead = giftLead(gift.kind);
	return gift.giver && gift.kind !== "staff-grant"
		? `${lead} from ${gift.giver.name}`
		: lead;
}
