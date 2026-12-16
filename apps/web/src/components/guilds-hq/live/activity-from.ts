// The guild's log from what the API already sends: who joined (the members)
// and who picked which contract (this week's picks). Medals, added points
// and levels have no timestamps yet, so they are not in it.
import type { GuildContractWeek } from "@hype/contracts/guild-contracts";
import type { GuildDetail } from "@hype/contracts/guilds";

import type { ActivityEntry } from "../types";

/** Newest entries the log keeps. */
const SHOWN = 7;

export function activityFrom(
	members: GuildDetail["members"],
	contracts: GuildContractWeek | null
): ActivityEntry[] {
	const joined = members.map(
		(m): ActivityEntry => ({
			at: m.joinedAt,
			id: `joined-${m.userId}`,
			kind: "joined",
			player: {
				avatar: m.avatar,
				name: m.name,
				steamId: m.steamId,
				userId: m.userId,
			},
		})
	);
	const picked = (contracts?.contracts ?? []).flatMap((c): ActivityEntry[] =>
		c.pickedBy
			? [
					{
						at: c.pickedAt,
						contract: c.name,
						id: `picked-${c.contractId}`,
						kind: "picked",
						player: c.pickedBy,
					},
				]
			: []
	);
	return [...joined, ...picked]
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
		.slice(0, SHOWN);
}
