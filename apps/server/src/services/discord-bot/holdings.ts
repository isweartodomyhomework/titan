// What /inventory and /wallet show: the asker's own items and balances, the
// same numbers as the inventory page and the wallet strip. Only ever the
// asker's own: the routes take the Discord id from the bot's header.

import { walletsOverview } from "../commerce/ledger";
import { netWorth } from "../game/economy/reads";
import { itemImageUrl } from "../inventory/catalog";
import { inventorySummary, listInventory } from "../inventory/queries";
import { findAsker } from "./asker";
import type { InventoryView, WalletView } from "./holdings-schemas";

const TOP = 5;
/** INVENTORY_ORDERS: Highest Price First. */
const PRICE_DESC = 5;

export async function inventoryView(discordId: string): Promise<InventoryView> {
	const asker = await findAsker(discordId);
	if (!asker) {
		return { status: "not_linked" };
	}
	const [summary, page, worth] = await Promise.all([
		inventorySummary(asker.userId),
		listInventory(asker.userId, {
			limit: TOP,
			mode: "group",
			order: PRICE_DESC,
			page: 1,
		}),
		netWorth(asker.steamId),
	]);
	return {
		held: summary.held,
		status: "ok",
		steamId: asker.steamId,
		top: page.items.map((i) => ({
			count: i.count,
			image: itemImageUrl(i.image) || null,
			name: i.name,
			price: i.price,
			quality: i.quality,
		})),
		total: summary.total,
		valueCents: worth?.itemsCents ?? 0,
	};
}

export async function walletView(discordId: string): Promise<WalletView> {
	const asker = await findAsker(discordId);
	if (!asker) {
		return { status: "not_linked" };
	}
	const { wallets } = await walletsOverview(asker.userId);
	return {
		status: "ok",
		wallets: wallets.map(({ balance, change24h, currency }) => ({
			balance,
			change24h,
			currency,
		})),
	};
}
