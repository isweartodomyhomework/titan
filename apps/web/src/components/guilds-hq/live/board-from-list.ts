// The guild board from the real list (GET /api/guilds) and the viewer's own
// guild (GET /api/guilds/me). The weekly parts of a row (counted members,
// level, yesterday's place) stay absent: the API has none of them.
import type { GuildSummary } from "@hype/contracts/guilds";

import type { BoardRow, GuildsBoard } from "../types";

const boardRow = (guild: GuildSummary): BoardRow => ({
	createdAt: guild.createdAt,
	guild: {
		color: guild.color,
		emblem: guild.emblem,
		id: guild.id,
		name: guild.name,
		tag: guild.tag,
	},
	hours: guild.playtimeHours,
	joinMode: guild.joinMode,
	memberCount: guild.memberCount,
	position: guild.position,
	score: guild.score,
	seats: guild.memberCap,
});

export function boardFromList(
	items: readonly GuildSummary[],
	mine: GuildSummary | null
): GuildsBoard {
	return {
		mine: mine ? boardRow(mine) : null,
		rows: items.map(boardRow),
	};
}
