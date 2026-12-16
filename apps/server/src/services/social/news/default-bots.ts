// The news bots the site always has, added from code so the News tab is
// never empty on a fresh database. Each is added once: staff can change,
// pause or delete it at /admin/feeds like any other, and one they deleted
// (its bot stays, "ended") never comes back.
import { feedUrlKey } from "@hype/contracts/news-text";
import { NewsBotModel, NewsFeedModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { TF2_NEWS_URL } from "../../discord-feeds/sources";

export interface DefaultBot {
	dailyCap: number;
	/** Newest items its first check posts, so the bot starts with news. */
	firstPosts: number;
	intervalMinutes: number;
	name: string;
	slug: string;
	url: string;
}

export const DEFAULT_NEWS_BOTS: readonly DefaultBot[] = [
	{
		dailyCap: 6,
		firstPosts: 1,
		intervalMinutes: 15,
		name: "TF2 Blog",
		slug: "tf2-blog",
		// TF2's own blog, the source the Discord's TF2 news channel reads too.
		url: TF2_NEWS_URL,
	},
];

async function addBot({ name, slug, ...feed }: DefaultBot): Promise<boolean> {
	if (await NewsBotModel.exists({ slug })) {
		return false;
	}
	const feeds = await NewsFeedModel.find().select("url").lean();
	if (feeds.some((f) => feedUrlKey(f.url) === feedUrlKey(feed.url))) {
		return false;
	}
	try {
		await withTransaction(async (session) => {
			const [bot] = await NewsBotModel.create([{ name, slug }], { session });
			await NewsFeedModel.create([{ ...feed, botId: bot?._id }], { session });
		});
		return true;
	} catch (error) {
		// Another replica added it first: the profile address is unique.
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	}
}

/** Adds the bots that are missing; returns the names of the ones it added. */
export async function ensureDefaultBots(
	bots: readonly DefaultBot[] = DEFAULT_NEWS_BOTS
): Promise<string[]> {
	const added = await Promise.all(bots.map(addBot));
	return bots.filter((_, i) => added[i]).map((bot) => bot.name);
}
