// Read side of the gift origin (#1053): the stored origin of a copy as the
// inventory, inspect and item history APIs send it. The giver is named like
// a player in the item history (./history-players.ts): a giver whose profile
// or inventory is private is left out for everybody but staff and the giver
// (the badge stays), and a staff grant never names the staff member.
import {
	ITEM_GIFT_KINDS,
	ITEM_GIFT_VIAS,
	type ItemGiftKind,
	type ItemGiftVia,
	type ItemGiftView,
	type ItemGiver,
} from "@hype/contracts/item-origin";
import {
	BankItemModel,
	InventoryItemModel,
	MarketListingModel,
	type mongoose,
} from "@hype/db";

import { type HistoryViewer, loadHistoryPlayers } from "./history-players";

/** An origin as read back (a lean row may carry nulls for unset fields). */
export interface OriginRead {
	at: Date | string;
	giverId?: mongoose.Types.ObjectId | string | null;
	kind: string;
	via?: string | null;
}

const KINDS = new Set<string>(ITEM_GIFT_KINDS);
const VIAS = new Set<string>(ITEM_GIFT_VIAS);
const isKind = (kind: string): kind is ItemGiftKind => KINDS.has(kind);
const viaOf = (via: string | null | undefined): ItemGiftVia | null =>
	via && VIAS.has(via) ? (via as ItemGiftVia) : null;

/** The API view of each origin, in order (null where there is none). */
export async function giftViews(
	origins: readonly (OriginRead | null | undefined)[],
	viewer: HistoryViewer | null
): Promise<(ItemGiftView | null)[]> {
	if (!origins.some(Boolean)) {
		return origins.map(() => null);
	}
	const players = await loadHistoryPlayers(
		origins.map((o) => (o && o.kind !== "staff-grant" ? o.giverId : null)),
		viewer
	);
	return origins.map((origin) => {
		if (!(origin && isKind(origin.kind))) {
			return null;
		}
		const player =
			origin.kind === "staff-grant" ? null : players.get(origin.giverId);
		// A masked (private) or unknown player has no Steam id: no name then.
		const giver: ItemGiver | null =
			player?.steamId != null
				? {
						avatar: player.avatar,
						name: player.name,
						nameColor: player.nameColor,
						steamId: player.steamId,
					}
				: null;
		return {
			at: new Date(origin.at).toISOString(),
			giver,
			kind: origin.kind,
			via: viaOf(origin.via),
		};
	});
}

type WithOrigin = { origin?: OriginRead | null } | null;

/**
 * The stored origin of the copy `serial` where it is now (`location` from
 * its last history entry): its inventory row, its open held row or its
 * active market listing. Null when it has none or is gone.
 */
export async function originOfSerial(
	serial: number,
	location: string
): Promise<OriginRead | null> {
	if (location === "inventory") {
		const row = await InventoryItemModel.findOne(
			{ serial },
			{ origin: 1 }
		).lean<WithOrigin>();
		return row?.origin ?? null;
	}
	if (location === "bank") {
		const row = await BankItemModel.findOne(
			{ deleted: false, serial },
			{ origin: 1 }
		).lean<WithOrigin>();
		return row?.origin ?? null;
	}
	if (location === "market") {
		const listing = await MarketListingModel.findOne(
			{ "snapshot.serial": serial, status: "active" },
			{ "snapshot.origin": 1 }
		).lean<{ snapshot?: WithOrigin } | null>();
		return listing?.snapshot?.origin ?? null;
	}
	return null;
}
