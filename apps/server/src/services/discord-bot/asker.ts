// The website account behind the Discord user who ran a command, for the
// answers about that user's own account. Always the owner asking, so private
// profiles are included and marked: the bot then shows the answer to the asker
// only.
import { type mongoose, ProfileModel } from "@hype/db";

import { findLink } from "./data";

export interface Asker {
	name: string;
	/** The asker's website profile is private. */
	private: boolean;
	steamId: string;
	userId: string;
}

/** Null: this Discord account is not linked to a website account. */
export async function findAsker(
	discordId: string | undefined
): Promise<Asker | null> {
	const link = discordId ? await findLink(discordId) : null;
	if (!link) {
		return null;
	}
	const p = await ProfileModel.findOne({ userId: link.userId })
		.select({ name: 1, "settings.privateProfile": 1, steamId: 1, userId: 1 })
		.lean<{
			name?: string;
			settings?: { privateProfile?: boolean } | null;
			steamId: string;
			userId: mongoose.Types.ObjectId;
		} | null>();
	return p
		? {
				name: p.name || p.steamId,
				private: Boolean(p.settings?.privateProfile),
				steamId: p.steamId,
				userId: String(p.userId),
			}
		: null;
}
