// What /servers shows: the listed game servers that are up, fullest first.
import { serverPlaceCode } from "@hype/game-contract/server-places";

import { getServerViews } from "../servers/live";
import { cached } from "../stats/cache";
import type { ServersView } from "./game-schemas";

const TTL_MS = 5000;
const SHOWN = 25;

export const serversView = (): Promise<ServersView> =>
	cached("discord:servers", TTL_MS, async () => {
		const { statusKnown, views } = await getServerViews(Date.now(), false);
		const up = views.flatMap((v) =>
			v.state ? [{ ...v, state: v.state }] : []
		);
		return {
			// `players` counts people only: the servers report bots apart.
			online: up.reduce((sum, { state }) => sum + state.players, 0),
			servers: up
				.slice(0, SHOWN)
				.map(({ countryId, flagId, region, serverId, state }) => ({
					bots: state.bots,
					countryCode: flagId || countryId || null,
					id: serverId,
					map: state.missionName || state.mapName,
					name: state.hostname,
					place: serverPlaceCode({ countryId, region }),
					players: state.players,
					slots: state.slots,
				})),
			statusKnown,
		};
	});
