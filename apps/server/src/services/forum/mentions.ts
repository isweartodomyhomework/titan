// Mention autocomplete (GET /api/forum/mentions). The site's one @ picker
// (#770) searches through /api/core/search/users; this route stays for older
// clients and uses the same search, so both find the same players.
import type { MentionSuggestion } from "@hype/contracts/forum";

import { searchUsers } from "../core/search";
import { withSearchSlot } from "../core/text-search";

export type { MentionSuggestion } from "@hype/contracts/forum";

const MENTION_LIMIT = 10;

export async function searchMentions(q: string): Promise<MentionSuggestion[]> {
	const hits = await withSearchSlot(() =>
		searchUsers(q.slice(0, 32), MENTION_LIMIT)
	);
	return hits.map((p) => ({
		avatar: p.avatar,
		name: p.name || p.username || p.steamId,
		steamId: p.steamId,
		token: p.username || (p.legacyId === null ? p.steamId : String(p.legacyId)),
	}));
}
