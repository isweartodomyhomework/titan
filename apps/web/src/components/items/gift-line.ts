// The words of the gift badge (#1053). Pure: the preview card's lines
// (./preview/preview-data.ts) are tested without React.
import { plainText } from "@hype/contracts/colour-codes";
import {
	giftLead,
	giftTitle,
	type ItemGiftView,
} from "@hype/contracts/item-origin";
import { formatDate } from "@/lib/format";

/** "Gifted by <name> · Dec 20, 2026", "Staff grant · Dec 20, 2026". */
export const giftLine = (gift: ItemGiftView): string =>
	`${plainText(giftTitle(gift))} · ${formatDate(gift.at)}`;

/** Words for a screen reader after the item's name: "Gift", "Giveaway prize". */
export const giftLabel = (gift: ItemGiftView): string => giftLead(gift.kind);
