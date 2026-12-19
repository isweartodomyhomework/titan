// Pure helpers of the community fight block (legends-fight.tsx and the
// parts it renders): time left, order and vote shares, the vote after the
// viewer's own pick, and the fight's news from the site's "Return of the
// Legends" news bot. No React, so they are tested on their own.
import type {
	LegendModifier,
	LegendOrder,
	LegendOrderStatus,
	LegendVote,
} from "@hype/contracts/legends-hunt";
import { botProfileSchema, newsItemSchema } from "@hype/contracts/news";

import { UPDATE_SLUG } from "./legends-data";

/** The fight on the update page: where the cards and sign-in lead. */
export const FIGHT_HREF = `/${UPDATE_SLUG}#legends`;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "2 days 4 h", "5 h 12 min", "14 min", "under a minute"; null once past. */
export function timeLeftText(untilMs: number, nowMs: number): string | null {
	const left = untilMs - nowMs;
	if (!Number.isFinite(left) || left <= 0) {
		return null;
	}
	if (left < MINUTE) {
		return "under a minute";
	}
	const days = Math.floor(left / DAY);
	const hours = Math.floor((left % DAY) / HOUR);
	const minutes = Math.floor((left % HOUR) / MINUTE);
	if (days > 0) {
		const unit = days === 1 ? "day" : "days";
		return hours > 0 ? `${days} ${unit} ${hours} h` : `${days} ${unit}`;
	}
	if (hours > 0) {
		return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
	}
	return `${minutes} min`;
}

/** Whether a hunt time reads as a real date (no "Wakes" line without one). */
export function validTime(value: string): boolean {
	return !Number.isNaN(Date.parse(value));
}

/** An order's progress, 0 to 100, whole. */
export function orderPercent(order: Pick<LegendOrder, "goal" | "progress">) {
	if (order.goal <= 0) {
		return 0;
	}
	const share = Math.floor((order.progress / order.goal) * 100);
	return Math.min(100, Math.max(0, share));
}

export const ORDER_STATUS_LABEL: Record<LegendOrderStatus, string> = {
	closed: "Closed",
	filled: "Filled",
	missed: "Missed",
	open: "Open",
};

/** "1 of 3 filled". */
export function ordersFilledText(orders: readonly LegendOrder[]): string {
	const filled = orders.filter((o) => o.status === "filled").length;
	return `${filled} of ${orders.length} filled`;
}

type VoteOption = LegendVote["options"][number];

/**
 * The options after the viewer moves their vote from `before` to `after`
 * (counts of the page's read, which may already hold `before`).
 */
export function votedOptions(
	options: readonly VoteOption[],
	before: LegendModifier | null,
	after: LegendModifier
): VoteOption[] {
	return options.map((option) => {
		let { votes } = option;
		if (before !== after) {
			if (option.id === before) {
				votes -= 1;
			}
			if (option.id === after) {
				votes += 1;
			}
		}
		return { ...option, votes: Math.max(0, votes) };
	});
}

/** Each option's share of the votes, whole percents (0 with no votes). */
export function voteShare(option: VoteOption, options: readonly VoteOption[]) {
	const total = options.reduce((sum, o) => sum + o.votes, 0);
	return total > 0 ? Math.round((option.votes / total) * 100) : 0;
}

/** The fight's news bot (apps/server services/legends/news.ts). */
export const LEGENDS_NEWS_SLUG = "return-of-the-legends";
export const LEGENDS_NEWS_PATH = `/api/social/bots/${LEGENDS_NEWS_SLUG}`;
/** Lines shown on the page; the bot's profile has the rest. */
export const LEGENDS_NEWS_MAX = 5;

export interface LegendsNewsLine {
	at: string;
	id: string;
	text: string;
	title: string;
}

/** The newest lines of the bot's profile, newest first; [] on a bad shape. */
export function legendsNewsFrom(profile: unknown): LegendsNewsLine[] {
	const answer = botProfileSchema.safeParse(profile);
	if (!answer.success) {
		return [];
	}
	const lines: LegendsNewsLine[] = [];
	for (const post of answer.data.latest) {
		const news = newsItemSchema.safeParse(post.news);
		const id = typeof post.id === "string" ? post.id : null;
		if (news.success && id) {
			lines.push({
				at: news.data.publishedAt,
				id,
				text: news.data.excerpt,
				title: news.data.title,
			});
		}
	}
	return lines
		.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
		.slice(0, LEGENDS_NEWS_MAX);
}
