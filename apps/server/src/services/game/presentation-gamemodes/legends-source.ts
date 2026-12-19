// Where a legend contribution happened, for the ledger (#870): the game
// server of the event, the map it runs (its install's heartbeat) and the
// game mode from the map's prefix. Class, weapon and team come from the
// plugin when it sends them (null otherwise). A website action (a finished
// contract) has no server or map.
import { legendModeOfMap } from "@hype/contracts/legends-ledger";
import { GameInstallModel } from "@hype/db";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";

export interface LegendSource {
	className: string | null;
	map: string | null;
	mode: string | null;
	serverId: ObjectId | null;
	team: string | null;
	weapon: string | null;
}

/** What the plugin may say about the player (all optional). */
export interface LegendPlayerDetail {
	className?: string | null;
	team?: string | null;
	weapon?: string | null;
}

const maps = new WeakMap<EventCtx, Promise<string | null>>();

/** The map the event's server runs (read once per event), or null. */
function mapOf(ctx: EventCtx): Promise<string | null> {
	let map = maps.get(ctx);
	if (!map) {
		map = GameInstallModel.findOne(
			{ installId: ctx.install.installId },
			{ map: 1 },
			{ session: ctx.session }
		)
			.lean<{ map?: string }>()
			.then((doc) => doc?.map || null);
		maps.set(ctx, map);
	}
	return map;
}

const clean = (v: string | null | undefined): string | null =>
	typeof v === "string" && v.trim() !== "" ? v.trim().toLowerCase() : null;

/** The ledger source of a game event (server, map, mode and what the plugin said). */
export async function legendSourceOf(
	ctx: EventCtx,
	detail: LegendPlayerDetail = {}
): Promise<LegendSource> {
	const game = ctx.origin !== "site";
	const map = game ? await mapOf(ctx) : null;
	return {
		className: clean(detail.className),
		map,
		mode: legendModeOfMap(map),
		serverId: game ? ctx.server._id : null,
		team: clean(detail.team),
		weapon: clean(detail.weapon),
	};
}
